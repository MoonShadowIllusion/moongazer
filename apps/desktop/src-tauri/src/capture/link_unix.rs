// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! The app's end of the capture mode on Linux: starting this exe elevated
//! through polkit, the two Unix sockets it connects back to, and the thread
//! that reads what it reports.

use std::hash::{BuildHasher, RandomState};
use std::io::{self, BufReader};
use std::os::fd::AsRawFd;
use std::os::unix::fs::{DirBuilderExt, PermissionsExt};
use std::os::unix::net::{UnixListener, UnixStream};
use std::path::PathBuf;
use std::process::{Child, Command as ProcessCommand, Stdio};
use std::sync::Mutex;
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use anyhow::{Context, anyhow};

use super::helper::ARG;
use super::ipc::{Command, PROTOCOL, Report};

/// From starting pkexec, through the polkit prompt and authentication, to
/// the capture mode connecting back. The prompt can wait for the user.
const CONNECT_TIMEOUT: Duration = Duration::from_secs(120);

pub enum LinkError {
    /// The user said no to the polkit prompt.
    Declined,
    Failed(anyhow::Error),
}

impl From<anyhow::Error> for LinkError {
    fn from(err: anyhow::Error) -> Self {
        Self::Failed(err)
    }
}

impl From<io::Error> for LinkError {
    fn from(err: io::Error) -> Self {
        Self::Failed(err.into())
    }
}

/// How a capture mode is started. Linux always asks through polkit.
pub enum Start {
    Plain,
    Elevated,
}

/// A running capture mode.
pub struct Link {
    child: Mutex<Child>,
    down: Option<UnixStream>,
    reader: Option<JoinHandle<()>>,
    dir: PathBuf,
}

impl Link {
    /// Starts the capture mode elevated and connects to it: there is no other
    /// way on Linux, so `_start` is only there for the common call site. Blocks
    /// while the user answers the polkit prompt. Every report then goes to
    /// `deliver` on a reader thread, and `None` once the sockets close.
    pub fn open(
        _owner: Option<isize>,
        _start: Start,
        deliver: impl FnMut(Option<Report>) + Send + 'static,
    ) -> Result<Self, LinkError> {
        let exe = std::env::current_exe().context("finding this exe")?;
        let dir = socket_dir()?;
        let up_path = dir.join(socket_name("up"));
        let down_path = dir.join(socket_name("down"));
        let up = UnixListener::bind(&up_path).context("creating the capture socket")?;
        let down = UnixListener::bind(&down_path).context("creating the command socket")?;
        for listener in [&up, &down] {
            listener.set_nonblocking(true)?;
            let path = listener
                .local_addr()?
                .as_pathname()
                .ok_or_else(|| anyhow!("the capture socket has no path"))?
                .to_path_buf();
            std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600))?;
        }

        let child = ProcessCommand::new(pkexec())
            .arg(&exe)
            .arg(ARG)
            .arg(&up_path)
            .arg(&down_path)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .context("starting the capture mode through pkexec")?;
        let mut child = child;
        let (up, down) = match connect(&mut child, &up, &down) {
            Ok(pipes) => pipes,
            Err(err) => {
                let _ = child.kill();
                let _ = child.wait();
                let _ = std::fs::remove_dir_all(&dir);
                return Err(err);
            }
        };
        if peer_uid(&up).is_err() || peer_uid(&up).ok() != Some(0) {
            let _ = child.kill();
            let _ = child.wait();
            let _ = std::fs::remove_dir_all(&dir);
            return Err(LinkError::Failed(anyhow!(
                "the capture mode did not run elevated"
            )));
        }
        if peer_uid(&down).ok() != Some(0) {
            let _ = child.kill();
            let _ = child.wait();
            let _ = std::fs::remove_dir_all(&dir);
            return Err(LinkError::Failed(anyhow!(
                "a process other than the capture mode opened its socket"
            )));
        }
        tracing::info!("capture mode connected");
        let reader = match std::thread::Builder::new()
            .name("moongazer-capture-socket".to_owned())
            .spawn(move || read_reports(up, deliver))
        {
            Ok(reader) => reader,
            Err(err) => {
                let _ = child.kill();
                let _ = child.wait();
                let _ = std::fs::remove_dir_all(&dir);
                return Err(LinkError::Failed(anyhow!(
                    "starting the socket reader failed: {err}"
                )));
            }
        };
        Ok(Self {
            child: Mutex::new(child),
            down: Some(down),
            reader: Some(reader),
            dir,
        })
    }

    pub fn send(&mut self, command: &Command) -> io::Result<()> {
        command.write(self.down.as_mut().expect("the link is open"))
    }

    /// The capture mode's exit code once it has exited.
    pub fn exit_code(&self) -> Option<u32> {
        let mut child = self.child.lock().unwrap_or_else(|error| error.into_inner());
        match child.try_wait() {
            Ok(Some(status)) => Some(status.code().unwrap_or(-1) as u32),
            _ => None,
        }
    }

    /// Says goodbye and waits up to `wait` for the capture mode to exit;
    /// true when it did. Closing the sockets tells it the same if the goodbye
    /// does not get through.
    pub fn close(mut self, wait: Duration) -> bool {
        let _ = self.send(&Command::Bye);
        let deadline = Instant::now() + wait;
        let mut exited = false;
        loop {
            {
                let mut child = self.child.lock().unwrap_or_else(|error| error.into_inner());
                match child.try_wait() {
                    Ok(Some(_)) => {
                        exited = true;
                        break;
                    }
                    Ok(None) => {}
                    Err(_) => break,
                }
            }
            if Instant::now() >= deadline {
                break;
            }
            std::thread::sleep(Duration::from_millis(20));
        }
        if !exited {
            let mut child = self.child.lock().unwrap_or_else(|error| error.into_inner());
            let _ = child.kill();
            let _ = child.wait();
        }
        drop(self.down.take());
        if let Some(reader) = self.reader.take() {
            let _ = reader.join();
        }
        let _ = std::fs::remove_dir_all(&self.dir);
        exited
    }
}

impl Drop for Link {
    fn drop(&mut self) {
        if let Ok(mut child) = self.child.lock()
            && let Ok(None) = child.try_wait()
        {
            let _ = child.kill();
            let _ = child.wait();
        }
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

/// polkit's runner, by absolute path when it is where distributions put it.
fn pkexec() -> PathBuf {
    ["/usr/bin/pkexec", "/bin/pkexec"]
        .iter()
        .map(PathBuf::from)
        .find(|path| path.is_file())
        .unwrap_or_else(|| PathBuf::from("pkexec"))
}

fn socket_name(end: &str) -> String {
    format!(
        "moongazer-capture-{}-{:016x}-{end}",
        std::process::id(),
        RandomState::new().hash_one(Instant::now())
    )
}

/// A private directory for the two sockets. `$XDG_RUNTIME_DIR` is already
/// private to the user; the fallback makes a mode-0700 folder in `/tmp`.
fn socket_dir() -> anyhow::Result<PathBuf> {
    let base = std::env::var_os("XDG_RUNTIME_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir);
    // Keep the directory name short: the two sockets add another ~45 bytes,
    // and a Unix socket path may not exceed SUN_LEN (108 bytes including the
    // terminating NUL).
    let dir = base.join(format!(
        "mg-{:016x}",
        RandomState::new().hash_one(Instant::now())
    ));
    std::fs::DirBuilder::new().mode(0o700).create(&dir)?;
    Ok(dir)
}

/// Waits until the capture mode has connected to both sockets, or pkexec
/// exited (declined or failed).
fn connect(
    child: &mut Child,
    up: &UnixListener,
    down: &UnixListener,
) -> Result<(UnixStream, UnixStream), LinkError> {
    let deadline = Instant::now() + CONNECT_TIMEOUT;
    let mut up_stream = None;
    let mut down_stream = None;
    loop {
        if up_stream.is_none() {
            match up.accept() {
                Ok((stream, _)) => up_stream = Some(stream),
                Err(err) if err.kind() == io::ErrorKind::WouldBlock => {}
                Err(err) => {
                    return Err(anyhow!(err).context("accepting the capture socket").into());
                }
            }
        }
        if down_stream.is_none() {
            match down.accept() {
                Ok((stream, _)) => down_stream = Some(stream),
                Err(err) if err.kind() == io::ErrorKind::WouldBlock => {}
                Err(err) => {
                    return Err(anyhow!(err).context("accepting the command socket").into());
                }
            }
        }
        // Take both only once both have connected: taking one alone would
        // drop it, and the helper never connects a second time.
        if up_stream.is_some() && down_stream.is_some() {
            let up = up_stream.take().expect("the socket connected");
            let down = down_stream.take().expect("the socket connected");
            return Ok((up, down));
        }
        match child.try_wait() {
            Ok(Some(status)) => {
                return Err(match status.code() {
                    Some(126) | Some(127) => LinkError::Declined,
                    _ => LinkError::Failed(anyhow!(
                        "the elevation prompt did not start the capture mode ({status})"
                    )),
                });
            }
            Ok(None) => {}
            Err(err) => return Err(anyhow!(err).context("waiting for pkexec").into()),
        }
        if Instant::now() >= deadline {
            return Err(anyhow!("the capture mode did not connect in time").into());
        }
        std::thread::sleep(Duration::from_millis(25));
    }
}

/// The user id on the other end of the socket, for the elevation check.
#[expect(unsafe_code, reason = "getsockopt fills a credentials struct")]
fn peer_uid(stream: &UnixStream) -> io::Result<u32> {
    let mut credentials = libc::ucred {
        pid: 0,
        uid: 0,
        gid: 0,
    };
    let mut length = std::mem::size_of::<libc::ucred>() as libc::socklen_t;
    // SAFETY: the option buffer points at a live ucred and its length.
    let result = unsafe {
        libc::getsockopt(
            stream.as_raw_fd(),
            libc::SOL_SOCKET,
            libc::SO_PEERCRED,
            (&raw mut credentials).cast(),
            &mut length,
        )
    };
    if result != 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(credentials.uid)
}

/// Delivers every report, the first of which must be a hello in this build's
/// protocol, then `None`.
fn read_reports(up: UnixStream, mut deliver: impl FnMut(Option<Report>)) {
    let mut up = BufReader::with_capacity(256 * 1024, up);
    match Report::read(&mut up) {
        Ok(Some(Report::Hello { protocol })) if protocol == PROTOCOL => {}
        Ok(Some(Report::Hello { protocol })) => {
            tracing::warn!(
                protocol,
                expected = PROTOCOL,
                "the capture mode is from another build"
            );
            deliver(None);
            return;
        }
        _ => {
            tracing::warn!("the capture mode did not say hello");
            deliver(None);
            return;
        }
    }
    loop {
        match Report::read(&mut up) {
            Ok(Some(report)) => deliver(Some(report)),
            Ok(None) => break,
            Err(err) => {
                tracing::warn!(error = %err, "reading from the capture mode failed");
                break;
            }
        }
    }
    deliver(None);
}
