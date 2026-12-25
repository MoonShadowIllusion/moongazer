// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! The capture mode (the "sync helper" in the UI): this same exe, started
//! by the app with [`ARG`] and a pipe name, with the app's rights, which
//! must be an administrator's unless Npcap captures without (see `service`).
//! It captures game frames
//! and passes them up the pipe. It decodes nothing, reads no keys or capture
//! pack, opens no window and never reaches the app's own setup (logging,
//! Tauri, the database): `main` branches here first.
//!
//! It takes no paths and no free-form commands, only [`Command`]s; a closed
//! pipe stops it like [`Command::Bye`]. Removing the app's grants (see
//! `grant`) is one more elevated job here.

use std::collections::BTreeMap;
use std::fs::{File, OpenOptions};
use std::io::{self, Write};
use std::os::windows::fs::OpenOptionsExt;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};

use anyhow::{Context, Result};
use tracing::field::{Field, Visit};
use tracing_subscriber::filter::{LevelFilter, Targets};
use tracing_subscriber::fmt::MakeWriter;
use tracing_subscriber::layer::{Context as LayerContext, Layer, SubscriberExt};
use tracing_subscriber::util::SubscriberInitExt;
use windows_sys::Win32::Storage::FileSystem::SECURITY_IDENTIFICATION;

use super::backend::{
    self, CapturedFrame, DUPLICATES_DROPPED, MERGED_DATAGRAMS_SEEN, PORT_RANGE, WIFI_FRAMES_SEEN,
};
use super::grant::{self, REVOKE_ARG};
use super::ipc::{Command, PROTOCOL, Report};
use crate::win;

/// The command-line switch that starts the capture mode.
pub const ARG: &str = "--capture";
/// Every pipe name the app makes starts so; the capture mode opens no other.
pub const PIPE_PREFIX: &str = r"\\.\pipe\moongazer-capture-";
/// Exists while a capture mode runs. The installer looks for it
/// (installer-hooks.nsh): it cannot replace the exe under a running capture
/// mode, nor end that elevated process. Named after the app's identifier, so
/// a build with another one does not hold up this one's installer.
const RUNNING_MUTEX: &str = concat!(r"Local\", env!("MOONGAZER_IDENTIFIER"), ".capture");

/// How long a capture waits for a frame before looking at its stop flag.
const POLL: Duration = Duration::from_millis(250);

/// Exit codes the app tells apart.
pub const EXIT_ARGUMENTS: i32 = 2;
pub const EXIT_PIPE: i32 = 3;
pub const EXIT_FAILED: i32 = 4;

/// Runs the capture mode or the grants' removal when the command line asks
/// for it, returning the exit code; `None` for a normal start. The capture
/// mode takes `<pipe name>`.
pub fn run_if_asked() -> Option<i32> {
    let mut args = std::env::args_os().skip(1);
    let mode = args.next()?;
    if mode != ARG && mode != REVOKE_ARG {
        return None;
    }
    // Before anything loads a DLL by name (see the function).
    win::capture::load_dlls_from_system32();
    let Some(args) = args
        .map(|arg| arg.into_string().ok())
        .collect::<Option<Vec<_>>>()
    else {
        return Some(EXIT_ARGUMENTS);
    };
    let args: Vec<&str> = args.iter().map(String::as_str).collect();
    let name = match (mode.to_str(), args.as_slice()) {
        (Some(ARG), [name]) => *name,
        (Some(REVOKE_ARG), [identifier, job @ ..])
            if grant::valid_identifier(identifier) && job.len() <= 1 =>
        {
            return Some(if grant::revoke(identifier, job.first().copied()).is_ok() {
                0
            } else {
                EXIT_FAILED
            });
        }
        _ => return Some(EXIT_ARGUMENTS),
    };
    if !valid_pipe_name(name) {
        return Some(EXIT_ARGUMENTS);
    }
    Some(match run(name) {
        Ok(()) => 0,
        Err(Failure::Pipe) => EXIT_PIPE,
        Err(Failure::Other(err)) => {
            tracing::error!(error = %format!("{err:#}"), "capture mode failed");
            EXIT_FAILED
        }
    })
}

/// The prefix, then only what the app puts in a name: digits, lowercase hex
/// and dashes.
fn valid_pipe_name(name: &str) -> bool {
    name.strip_prefix(PIPE_PREFIX).is_some_and(|rest| {
        !rest.is_empty()
            && rest.len() <= 64
            && rest
                .bytes()
                .all(|byte| byte.is_ascii_digit() || (b'a'..=b'f').contains(&byte) || byte == b'-')
    })
}

enum Failure {
    /// The pipes could not be opened: nobody to tell anything to.
    Pipe,
    Other(anyhow::Error),
}

/// The pipe up to the app, shared by every thread that reports.
type Up = Arc<Mutex<File>>;

fn send(up: &Up, report: &Report) -> io::Result<()> {
    report.write(&mut *up.lock().unwrap_or_else(|e| e.into_inner()))
}

fn open_pipe(name: &str, write: bool) -> io::Result<File> {
    OpenOptions::new()
        .read(!write)
        .write(write)
        // The app's end may not act as this elevated process.
        .security_qos_flags(SECURITY_IDENTIFICATION)
        .open(name)
}

fn run(name: &str) -> Result<(), Failure> {
    let _running = win::capture::named_mutex(RUNNING_MUTEX);
    let up = open_pipe(&format!("{name}-up"), true).map_err(|_| Failure::Pipe)?;
    let mut down = open_pipe(&format!("{name}-down"), false).map_err(|_| Failure::Pipe)?;
    let up: Up = Arc::new(Mutex::new(up));
    log_to(&up);
    send(&up, &Report::Hello { protocol: PROTOCOL })
        .context("saying hello")
        .map_err(Failure::Other)?;
    tracing::info!("capture mode ready");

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
                let way = Way {
                    compatible,
                    narrow,
                    etw,
                    npcap,
                };
                capture = Some(Capture::start(way, up.clone()));
            }
            Command::Bye => break Ok(()),
        }
    };
    // The backend's own cleanup (pktmon's ETW session above all) runs when
    // it drops on its thread, so the thread is always joined: exiting with a
    // capture running would leave a system-wide ETW session behind.
    if let Some(running) = capture {
        running.stop();
    }
    tracing::info!("capture mode exiting");
    result.map_err(Failure::Other)
}

/// How to capture, as the start command says.
#[derive(Clone, Copy)]
struct Way {
    compatible: bool,
    narrow: bool,
    etw: bool,
    npcap: bool,
}

/// One running capture: a thread that owns the backend.
struct Capture {
    stop: Arc<AtomicBool>,
    thread: JoinHandle<()>,
}

impl Capture {
    fn start(way: Way, up: Up) -> Self {
        let stop = Arc::new(AtomicBool::new(false));
        let flag = stop.clone();
        let thread = std::thread::Builder::new()
            .name("moongazer-capture".to_owned())
            .spawn(move || capture(way, &flag, &up))
            .expect("a thread can be started");
        Self { stop, thread }
    }

    fn stop(self) {
        self.stop.store(true, Ordering::Relaxed);
        if self.thread.join().is_err() {
            tracing::error!("the capture thread panicked");
        }
    }
}

fn capture(way: Way, stop: &AtomicBool, up: &Up) {
    let Way {
        compatible,
        narrow,
        etw,
        npcap,
    } = way;
    MERGED_DATAGRAMS_SEEN.store(false, Ordering::Relaxed);
    WIFI_FRAMES_SEEN.store(false, Ordering::Relaxed);
    DUPLICATES_DROPPED.store(0, Ordering::Relaxed);
    let mut missed_told = MISSED_WRITES.load(Ordering::Relaxed);
    let created = backend::create_capture(compatible, narrow, etw, npcap);
    let (mut backend, without_pktmon) = match created {
        Ok(created) => created,
        Err(err) => {
            tracing::warn!(compatible, etw, npcap, "capture did not start");
            let _ = send(up, &Report::Failed(err.to_string()));
            return;
        }
    };
    tracing::info!(
        compatible,
        narrow,
        etw,
        npcap,
        without_pktmon,
        "capture started"
    );
    if send(up, &Report::Started { without_pktmon }).is_err() {
        return;
    }
    let mut frames: u64 = 0;
    let mut merged_told = false;
    let mut wifi_told = false;
    let mut stats = Stats::default();
    let mut stats_at = Instant::now();
    while !stop.load(Ordering::Relaxed) {
        if stats_at.elapsed() >= STATS_EVERY {
            stats.log();
            stats_at = Instant::now();
        }
        match backend.next_packet(POLL) {
            Ok(Some(frame)) => {
                frames += 1;
                stats.count(&frame);
                if send(up, &Report::Frame(frame.data)).is_err() {
                    break;
                }
            }
            Ok(None) => {}
            Err(err) => {
                tracing::warn!("capture stopped on an error");
                let _ = send(up, &Report::Failed(err.to_string()));
                break;
            }
        }
        if !compatible && !merged_told && MERGED_DATAGRAMS_SEEN.load(Ordering::Relaxed) {
            merged_told = true;
            let _ = send(up, &Report::Merged);
        }
        let missed = MISSED_WRITES.load(Ordering::Relaxed);
        if missed > missed_told {
            let _ = send(up, &Report::Missed(missed - missed_told));
            missed_told = missed;
        }
        if !compatible && !wifi_told && WIFI_FRAMES_SEEN.load(Ordering::Relaxed) {
            wifi_told = true;
            let _ = send(up, &Report::Wifi);
        }
    }
    drop(backend);
    stats.log();
    tracing::info!(
        frames,
        duplicates = DUPLICATES_DROPPED.load(Ordering::Relaxed),
        etw_losses = ?backend::etw_losses(),
        "capture stopped"
    );
}

/// How often a running capture logs what it has seen.
const STATS_EVERY: Duration = Duration::from_secs(30);

/// The game datagrams a capture saw since its last stats line, by direction
/// and by the pktmon data source that delivered them (ids only): a capture
/// that lost one direction shows at once.
#[derive(Default)]
struct Stats {
    sent: u64,
    received: u64,
    other: u64,
    sources: BTreeMap<u16, u64>,
}

impl Stats {
    fn count(&mut self, frame: &CapturedFrame) {
        match sent_by_client(&frame.data) {
            Some(true) => self.sent += 1,
            Some(false) => self.received += 1,
            None => self.other += 1,
        }
        if let Some(source) = frame.source {
            *self.sources.entry(source).or_default() += 1;
        }
    }

    fn log(&mut self) {
        if self.sent + self.received + self.other > 0 {
            tracing::info!(
                sent = self.sent,
                received = self.received,
                other = self.other,
                sources = ?self.sources,
                "capture stats"
            );
        }
        *self = Self::default();
    }
}

/// Whether an Ethernet frame's UDP datagram went to a game port (the client
/// sent it) or came from one; `None` when it is neither or cannot be read.
fn sent_by_client(frame: &[u8]) -> Option<bool> {
    let udp = match u16::from_be_bytes([*frame.get(12)?, *frame.get(13)?]) {
        0x0800 => {
            let header_len = usize::from(frame.get(14)? & 0x0F) * 4;
            (*frame.get(23)? == 17).then_some(14 + header_len)?
        }
        0x86DD => (*frame.get(20)? == 17).then_some(54)?,
        _ => return None,
    };
    let port = |at: usize| Some(u16::from_be_bytes([*frame.get(at)?, *frame.get(at + 1)?]));
    let games = PORT_RANGE.0..=PORT_RANGE.1;
    if games.contains(&port(udp + 2)?) {
        Some(true)
    } else if games.contains(&port(udp)?) {
        Some(false)
    } else {
        None
    }
}

/// Sends this process's log lines up the pipe, where the app writes them to
/// its own log. Same levels as the app's log (see `logging`), with the app's
/// time stamp instead of this one's.
fn log_to(up: &Up) {
    let levels = Targets::new()
        .with_default(LevelFilter::INFO)
        .with_target("teyvatme", LevelFilter::ERROR);
    let writer = PipeLog(up.clone());
    let _ = tracing_subscriber::registry()
        .with(levels)
        .with(MissedWrites)
        .with(
            tracing_subscriber::fmt::layer()
                .with_writer(writer)
                .with_ansi(false)
                .without_time(),
        )
        .try_init();
    std::panic::set_hook(Box::new(|info| {
        // The location is a path on the build machine; the message is enough.
        tracing::error!(
            message = info.payload_as_str().unwrap_or(""),
            "capture mode panicked"
        );
    }));
}

/// Packets pktmon's real-time stream could not write, in this process.
static MISSED_WRITES: AtomicU64 = AtomicU64::new(0);

/// Counts into `MISSED_WRITES` what pktmon's real-time stream says it could
/// not write: a log line is its only word on it. When the stream loses part of
/// a login, the app moves pktmon to the network interfaces only.
struct MissedWrites;

impl<S: tracing::Subscriber> Layer<S> for MissedWrites {
    fn on_event(&self, event: &tracing::Event<'_>, _: LayerContext<'_, S>) {
        let mut message = Message(None);
        event.record(&mut message);
        if let Some(count) = message.0.as_deref().and_then(missed_writes) {
            MISSED_WRITES.fetch_add(count, Ordering::Relaxed);
        }
    }
}

struct Message(Option<String>);

impl Visit for Message {
    fn record_debug(&mut self, field: &Field, value: &dyn std::fmt::Debug) {
        if field.name() == "message" {
            self.0 = Some(format!("{value:?}"));
        }
    }
}

/// The count in pktmon's "missed writing packets!!: 24".
fn missed_writes(message: &str) -> Option<u64> {
    message
        .strip_prefix("missed writing packets!!: ")?
        .trim()
        .parse()
        .ok()
}

struct PipeLog(Up);

impl<'a> MakeWriter<'a> for PipeLog {
    type Writer = LogLine;

    fn make_writer(&'a self) -> Self::Writer {
        LogLine {
            up: self.0.clone(),
            line: Vec::new(),
        }
    }
}

/// One event's formatted line, sent when the formatter is done with it.
struct LogLine {
    up: Up,
    line: Vec<u8>,
}

impl Write for LogLine {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.line.extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

impl Drop for LogLine {
    fn drop(&mut self) {
        let line = String::from_utf8_lossy(&self.line);
        let line = line.trim_end();
        if !line.is_empty() {
            // A log line that cannot be sent has nowhere else to go.
            let _ = send(&self.up, &Report::Log(line.to_owned()));
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_apps_own_pipe_names_are_opened() {
        assert!(valid_pipe_name(
            r"\\.\pipe\moongazer-capture-1234-00ff1a2b3c4d5e6f"
        ));
        assert!(!valid_pipe_name(r"\\.\pipe\moongazer-capture-"));
        assert!(!valid_pipe_name(r"\\.\pipe\other-1234"));
        assert!(!valid_pipe_name(r"\\.\pipe\moongazer-capture-..\x"));
        assert!(!valid_pipe_name(r"\\server\pipe\moongazer-capture-12"));
        assert!(!valid_pipe_name(r"\\.\pipe\moongazer-capture-12AB"));
    }

    /// An Ethernet frame holding a UDP datagram (`protocol` 17) or another
    /// protocol, from `source` to `destination`.
    fn frame(ipv6: bool, protocol: u8, source: u16, destination: u16) -> Vec<u8> {
        let mut frame = vec![0u8; 12];
        if ipv6 {
            frame.extend_from_slice(&[0x86, 0xDD]);
            let mut ip = vec![0u8; 40];
            ip[0] = 0x60;
            ip[6] = protocol;
            frame.extend_from_slice(&ip);
        } else {
            frame.extend_from_slice(&[0x08, 0x00]);
            let mut ip = vec![0u8; 20];
            ip[0] = 0x45;
            ip[9] = protocol;
            frame.extend_from_slice(&ip);
        }
        frame.extend_from_slice(&source.to_be_bytes());
        frame.extend_from_slice(&destination.to_be_bytes());
        frame.extend_from_slice(&[0; 4]);
        frame
    }

    #[test]
    fn a_game_datagrams_direction_is_read_from_its_ports() {
        assert_eq!(sent_by_client(&frame(false, 17, 55584, 22101)), Some(true));
        assert_eq!(sent_by_client(&frame(false, 17, 22102, 55584)), Some(false));
        assert_eq!(sent_by_client(&frame(true, 17, 22101, 55584)), Some(false));
        assert_eq!(sent_by_client(&frame(true, 17, 55584, 22102)), Some(true));
        // Not UDP, not a game port, or cut short.
        assert_eq!(sent_by_client(&frame(false, 6, 55584, 22101)), None);
        assert_eq!(sent_by_client(&frame(false, 17, 55584, 443)), None);
        assert_eq!(sent_by_client(&frame(false, 17, 55584, 22101)[..36]), None);
        assert_eq!(sent_by_client(&[]), None);
    }

    #[test]
    fn pktmons_missed_writes_are_read_from_its_log_line() {
        assert_eq!(missed_writes("missed writing packets!!: 4285"), Some(4285));
        assert_eq!(missed_writes("missed reading packets!!: 7"), None);
        assert_eq!(missed_writes("Capture started"), None);
    }

    #[test]
    fn a_logged_missed_write_is_counted() {
        let before = MISSED_WRITES.load(Ordering::Relaxed);
        let subscriber = tracing_subscriber::registry().with(MissedWrites);
        tracing::subscriber::with_default(subscriber, || {
            tracing::warn!(target: "pktmon::realtime", "missed writing packets!!: {}", 12);
        });
        assert_eq!(MISSED_WRITES.load(Ordering::Relaxed) - before, 12);
    }
}
