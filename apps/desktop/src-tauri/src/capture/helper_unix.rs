// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! The capture mode on Linux: this same exe, started elevated through
//! polkit, connecting back to two Unix sockets the app listens on. It only
//! captures game frames and passes them up; decoding stays in the app.

use std::io::{self, Write};
use std::os::unix::net::UnixStream;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::Duration;

use anyhow::{Context, Result};

use super::backend;
use super::ipc::{Command, PROTOCOL, Report};

/// The command-line switch that starts the capture mode.
pub const ARG: &str = "--capture";
/// How long a capture waits for a frame before looking at its stop flag.
const POLL: Duration = Duration::from_millis(250);

/// Exit codes the app tells apart.
pub const EXIT_ARGUMENTS: i32 = 2;
pub const EXIT_PIPE: i32 = 3;
pub const EXIT_FAILED: i32 = 4;

/// Runs the capture mode when the command line asks for it, returning the
/// exit code; `None` for a normal start. The arguments are the two socket
/// paths the app listens on.
pub fn run_if_asked() -> Option<i32> {
    let mut args = std::env::args_os().skip(1);
    if args.next()? != std::ffi::OsStr::new(ARG) {
        return None;
    }
    let up = args.next().and_then(|arg| arg.into_string().ok());
    let down = args.next().and_then(|arg| arg.into_string().ok());
    if args.next().is_some() {
        return Some(EXIT_ARGUMENTS);
    }
    let (Some(up), Some(down)) = (up, down) else {
        return Some(EXIT_ARGUMENTS);
    };
    if !valid_socket(&up) || !valid_socket(&down) {
        return Some(EXIT_ARGUMENTS);
    }
    Some(match run(&up, &down) {
        Ok(()) => 0,
        Err(Failure::Pipe) => EXIT_PIPE,
        Err(Failure::Other(err)) => {
            let _ = writeln!(io::stderr(), "moongazer capture mode failed: {err:#}");
            EXIT_FAILED
        }
    })
}

/// The socket must be an absolute path under a runtime folder whose name the
/// app made: `moongazer-capture-…-up` or `…-down`.
fn valid_socket(path: &str) -> bool {
    let path = Path::new(path);
    let Some(name) = path.file_name().and_then(|name| name.to_str()) else {
        return false;
    };
    path.is_absolute()
        && name.len() <= 96
        && (name
            .strip_suffix("-up")
            .or_else(|| name.strip_suffix("-down")))
        .is_some_and(|stem| {
            stem.strip_prefix("moongazer-capture-").is_some_and(|rest| {
                !rest.is_empty()
                    && rest.bytes().all(|byte| {
                        byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte) || byte == b'-'
                    })
            })
        })
}

enum Failure {
    /// The sockets could not be opened: nobody to tell anything to.
    Pipe,
    Other(anyhow::Error),
}

type Up = Arc<Mutex<UnixStream>>;

fn send(up: &Up, report: &Report) -> io::Result<()> {
    report.write(&mut *up.lock().unwrap_or_else(|error| error.into_inner()))
}

fn run(up_path: &str, down_path: &str) -> Result<(), Failure> {
    let up = UnixStream::connect(up_path).map_err(|_| Failure::Pipe)?;
    let mut down = UnixStream::connect(down_path).map_err(|_| Failure::Pipe)?;
    let up: Up = Arc::new(Mutex::new(up));
    send(&up, &Report::Hello { protocol: PROTOCOL })
        .context("saying hello")
        .map_err(Failure::Other)?;

    let mut capture: Option<Capture> = None;
    let result = loop {
        let command = match Command::read(&mut down) {
            Ok(Some(command)) => command,
            Ok(None) => break Ok(()),
            Err(err) => break Err(anyhow::Error::from(err).context("reading a command")),
        };
        match command {
            Command::Start {
                compatible,
                narrow,
                etw,
                npcap,
            } => {
                if let Some(running) = capture.take() {
                    running.stop();
                }
                capture = Some(Capture::start(compatible, narrow, etw, npcap, up.clone()));
            }
            Command::Bye => break Ok(()),
        }
    };
    if let Some(running) = capture {
        running.stop();
    }
    result.map_err(Failure::Other)
}

struct Capture {
    stop: Arc<AtomicBool>,
    thread: JoinHandle<()>,
}

impl Capture {
    fn start(compatible: bool, narrow: bool, etw: bool, npcap: bool, up: Up) -> Self {
        let stop = Arc::new(AtomicBool::new(false));
        let flag = stop.clone();
        let thread = std::thread::Builder::new()
            .name("moongazer-capture".to_owned())
            .spawn(move || capture(compatible, narrow, etw, npcap, &flag, &up))
            .expect("a thread can be started");
        Self { stop, thread }
    }

    fn stop(self) {
        self.stop.store(true, Ordering::Relaxed);
        if self.thread.join().is_err() {
            let _ = writeln!(io::stderr(), "moongazer capture thread panicked");
        }
    }
}

fn capture(compatible: bool, narrow: bool, etw: bool, npcap: bool, stop: &AtomicBool, up: &Up) {
    let mut backend = match backend::create_capture(compatible, narrow, etw, npcap) {
        Ok(backend) => backend,
        Err(err) => {
            let _ = send(up, &Report::Failed(err.to_string()));
            return;
        }
    };
    let started = Report::Started {
        without_pktmon: false,
    };
    if send(up, &started).is_err() {
        return;
    }
    while !stop.load(Ordering::Relaxed) {
        match backend.next_packet(POLL) {
            Ok(Some(frame)) => {
                if send(up, &Report::Frame(frame.data)).is_err() {
                    break;
                }
            }
            Ok(None) => {}
            Err(err) => {
                let _ = send(up, &Report::Failed(err.to_string()));
                break;
            }
        }
    }
}
