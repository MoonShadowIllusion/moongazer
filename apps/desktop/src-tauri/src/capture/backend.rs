// SPDX-License-Identifier: MIT
// Copyright (c) 2026 tawan475
// Portions copyright (c) 2025 Erik Gilling and irminsul contributors
// See THIRD_PARTY_NOTICES.md.
// Changes copyright (c) 2026 Capybara_sea
// Modified from apps/desktop/src/capture.rs of
// https://github.com/tawan475/teyvat.me-capture at v1.17.28.

// Only pktmon reports copies, so off Windows only the tests build this.
#[cfg(any(windows, test))]
mod dedupe;
#[cfg(windows)]
mod npcap_backend;
#[cfg(windows)]
mod pktmon_backend;
#[cfg(windows)]
mod raw_backend;
#[cfg(target_os = "linux")]
#[path = "backend_unix.rs"]
mod unix_backend;

use std::fmt::{Debug, Display};
#[cfg(windows)]
use std::sync::atomic::{AtomicBool, AtomicU64};
#[cfg(windows)]
use std::sync::{Arc, mpsc};
#[cfg(windows)]
use std::thread::{self, JoinHandle};
#[cfg(not(windows))]
use std::time::Duration;
#[cfg(windows)]
use std::time::{Duration, Instant};

use anyhow::Error;

#[cfg(windows)]
use dedupe::{DEDUPE_CAPACITY, DEDUPE_WINDOW, Deduper};

#[cfg(windows)]
pub use npcap_backend::{admin_only as npcap_admin_only, installed as npcap_installed};

/// Npcap is a Windows capture driver; the Linux capture needs no install.
#[cfg(target_os = "linux")]
pub fn npcap_installed() -> bool {
    false
}

/// The Linux capture always needs administrator rights.
#[cfg(target_os = "linux")]
pub fn npcap_admin_only() -> bool {
    true
}

pub const PORT_RANGE: (u16, u16) = (22101, 22102);

/// Duplicate copies of a datagram a capture backend dropped, for the stats
/// line. Only pktmon reports copies; see `dedupe`.
#[cfg(windows)]
pub static DUPLICATES_DROPPED: AtomicU64 = AtomicU64::new(0);

/// Set when pktmon's real-time stream delivered a merged game datagram (see
/// [`is_merged_datagram`]). The monitor takes it and moves capture to pktmon's
/// ETW path: the stream drops every packet over 9000 bytes, and on a PC that
/// merges incoming UDP that was a third of the game's traffic, the login's key
/// included.
#[cfg(windows)]
pub static MERGED_DATAGRAMS_SEEN: AtomicBool = AtomicBool::new(false);

/// Set when pktmon delivered a Wi-Fi adapter's 802.11 frames. Not upstream:
/// on such an adapter a capture on the network interfaces only gets nothing
/// outbound (upstream's crates/pktmon/VENDORED.md), so the app does not
/// narrow it.
#[cfg(windows)]
pub static WIFI_FRAMES_SEEN: AtomicBool = AtomicBool::new(false);

/// Events and buffers pktmon's ETW session has lost so far (compatible
/// capture), for the stats line; `None` when that session isn't running.
#[cfg(windows)]
pub fn etw_losses() -> Option<(u32, u32)> {
    pktmon::etw_session_losses()
}

/// The largest IP packet a game server's datagram arrives in on its own. Its
/// KCP packets stay well under this (~1,230 bytes); anything bigger came in
/// one piece only because this PC merged several datagrams into it (UDP
/// receive offload, Windows 11 24H2), since the path between can't carry it.
#[cfg(any(windows, test))]
const LARGEST_SINGLE_IP_PACKET: usize = 1500;

/// Whether `frame` is several of the game server's datagrams merged into one:
/// UDP from a game port in an IP packet bigger than any the path can carry,
/// and not an IP fragment.
#[cfg(any(windows, test))]
pub fn is_merged_datagram(frame: &[u8]) -> bool {
    let Some(ethertype) = frame.get(12..14) else {
        return false;
    };
    let (udp, ip_len) = match u16::from_be_bytes([ethertype[0], ethertype[1]]) {
        0x0800 => {
            let Some(header) = frame.get(14..34) else {
                return false;
            };
            let header_len = usize::from(header[0] & 0x0F) * 4;
            let fragmented = u16::from_be_bytes([header[6], header[7]]) & 0x3FFF != 0;
            if header[9] != 17 || header_len < 20 || fragmented {
                return false;
            }
            let ip_len = usize::from(u16::from_be_bytes([header[2], header[3]]));
            (frame.get(14 + header_len..), ip_len)
        }
        0x86DD => {
            let Some(header) = frame.get(14..54) else {
                return false;
            };
            if header[6] != 17 {
                return false;
            }
            let ip_len = 40 + usize::from(u16::from_be_bytes([header[4], header[5]]));
            (frame.get(54..), ip_len)
        }
        _ => return false,
    };
    let Some(ports) = udp.and_then(|udp| udp.get(0..2)) else {
        return false;
    };
    let source = u16::from_be_bytes([ports[0], ports[1]]);
    (PORT_RANGE.0..=PORT_RANGE.1).contains(&source) && ip_len > LARGEST_SINGLE_IP_PACKET
}

#[derive(Debug)]
#[allow(dead_code)]
pub enum CaptureError {
    Filter(Error),
    Capture { has_captured: bool, error: Error },
    CaptureClosed,
    ChannelClosed,
    SavefileError(Error),
}

impl Display for CaptureError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            CaptureError::Filter(e) => write!(f, "Filter error: {}", e),
            CaptureError::Capture {
                has_captured,
                error,
            } => write!(
                f,
                "Capture error (has_captured = {}): {}",
                has_captured, error
            ),
            CaptureError::CaptureClosed => write!(f, "Capture closed"),
            CaptureError::ChannelClosed => write!(f, "Channel closed"),
            CaptureError::SavefileError(e) => write!(f, "Savefile open error: {}", e),
        }
    }
}

pub type Result<T> = std::result::Result<T, CaptureError>;

/// One captured Ethernet frame and, when the backend reports where in the
/// stack it was seen (pktmon's components), that point, so the packet log can
/// say which component delivered each frame.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct CapturedFrame {
    pub data: Vec<u8>,
    pub source: Option<u16>,
}

impl CapturedFrame {
    /// A frame from a backend with one point of capture.
    pub fn plain(data: Vec<u8>) -> Self {
        Self { data, source: None }
    }
}

pub trait CaptureBackend: Send {
    /// Waits at most `timeout` for a frame: `None` when none came.
    fn next_packet(&mut self, timeout: Duration) -> Result<Option<CapturedFrame>>;
}

#[cfg(windows)]
const MERGED_POLL: Duration = Duration::from_millis(100);

/// Runs several backends together and merges their frames, dropping copies
/// more than one of them saw. Accelerator process-mode redirection can make
/// raw sockets see only the server's direction and pktmon only the client's;
/// together they carry both.
#[cfg(windows)]
struct MergedBackend {
    rx: mpsc::Receiver<CapturedFrame>,
    stop: Arc<AtomicBool>,
    threads: Vec<JoinHandle<()>>,
    dedupe: Deduper,
}

#[cfg(windows)]
impl MergedBackend {
    fn new(sources: Vec<Box<dyn CaptureBackend>>) -> Result<Self> {
        let (tx, rx) = mpsc::channel();
        let stop = Arc::new(AtomicBool::new(false));
        let mut threads = Vec::with_capacity(sources.len());
        for (index, mut source) in sources.into_iter().enumerate() {
            let tx = tx.clone();
            let thread_stop = stop.clone();
            let spawned = thread::Builder::new()
                .name(format!("moongazer-capture-{index}"))
                .spawn(move || {
                    while !thread_stop.load(std::sync::atomic::Ordering::Relaxed) {
                        match source.next_packet(MERGED_POLL) {
                            Ok(Some(frame)) => {
                                if tx.send(frame).is_err() {
                                    break;
                                }
                            }
                            Ok(None) => {}
                            Err(err) => {
                                tracing::warn!("a merged capture source stopped: {err}");
                                break;
                            }
                        }
                    }
                });
            match spawned {
                Ok(thread) => threads.push(thread),
                Err(e) => {
                    stop.store(true, std::sync::atomic::Ordering::Relaxed);
                    drop(rx);
                    for thread in threads {
                        let _ = thread.join();
                    }
                    return Err(CaptureError::Capture {
                        has_captured: false,
                        error: anyhow::anyhow!("can't start a capture thread: {e}"),
                    });
                }
            }
        }
        drop(tx);
        Ok(Self {
            rx,
            stop,
            threads,
            dedupe: Deduper::new(DEDUPE_CAPACITY * 2, DEDUPE_WINDOW),
        })
    }
}

#[cfg(windows)]
impl CaptureBackend for MergedBackend {
    fn next_packet(&mut self, timeout: Duration) -> Result<Option<CapturedFrame>> {
        let deadline = Instant::now() + timeout;
        loop {
            let remaining = deadline.saturating_duration_since(Instant::now());
            let frame = match self.rx.recv_timeout(remaining) {
                Ok(frame) => frame,
                Err(mpsc::RecvTimeoutError::Timeout) => return Ok(None),
                Err(mpsc::RecvTimeoutError::Disconnected) => {
                    return Err(CaptureError::CaptureClosed);
                }
            };
            if self.dedupe.is_duplicate(&frame.data, Instant::now()) {
                DUPLICATES_DROPPED.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                continue;
            }
            return Ok(Some(frame));
        }
    }
}

#[cfg(windows)]
impl Drop for MergedBackend {
    fn drop(&mut self) {
        self.stop.store(true, std::sync::atomic::Ordering::Relaxed);
        for thread in self.threads.drain(..) {
            let _ = thread.join();
        }
    }
}

/// `compatible` (Windows) runs raw sockets in receive-all mode together with
/// pktmon's real-time stream, merging their frames and dropping copies both
/// saw: accelerator process-mode redirection can leave raw sockets with only
/// the server's direction and pktmon with only the client's. pktmon's ETW path
/// is the fallback when no receive-all socket can be opened. Not upstream:
/// `narrow` has the real-time stream capture on the network interfaces only,
/// and `etw` has the compatible capture take the ETW path at once: on some PCs
/// the raw sockets get almost none of the game's packets. `npcap` captures
/// through Npcap, which the player installed, with no fallback: they picked
/// it. Where pktmon does not start, raw sockets capture in its place, which
/// the answer's `true` says.
#[cfg(windows)]
pub fn create_capture(
    compatible: bool,
    narrow: bool,
    etw: bool,
    npcap: bool,
) -> Result<(Box<dyn CaptureBackend>, bool)> {
    if npcap {
        Ok((Box::new(npcap_backend::NpcapBackend::new()?), false))
    } else if compatible && !etw {
        match raw_backend::RawSocketBackend::new() {
            Ok(raw) => {
                let sources: Vec<Box<dyn CaptureBackend>> = match pktmon_backend::PktmonBackend::new(
                    false, false,
                ) {
                    Ok(pktmon) => {
                        tracing::info!(
                            "compatible capture runs raw sockets and pktmon together; accelerator process mode can put each direction where only one of them sees it"
                        );
                        vec![Box::new(raw), Box::new(pktmon)]
                    }
                    Err(err) => {
                        tracing::warn!(
                            "pktmon unavailable alongside raw sockets, using raw sockets only: {err}"
                        );
                        vec![Box::new(raw)]
                    }
                };
                Ok((Box::new(MergedBackend::new(sources)?), false))
            }
            Err(e) => {
                tracing::warn!("raw socket capture unavailable, using pktmon's ETW path: {e}");
                let backend = pktmon_backend::PktmonBackend::new(true, false)?;
                Ok((Box::new(backend), false))
            }
        }
    } else {
        match pktmon_backend::PktmonBackend::new(compatible, narrow && !compatible) {
            Ok(backend) => Ok((Box::new(backend), false)),
            // Some Windows installs have no PktMonApi.dll at all; raw sockets
            // need only Winsock.
            Err(e) => {
                tracing::warn!("pktmon unavailable, using raw socket capture: {e}");
                match raw_backend::RawSocketBackend::new() {
                    Ok(backend) => Ok((Box::new(backend), true)),
                    Err(raw) => {
                        tracing::warn!("raw socket capture unavailable too: {raw}");
                        Err(e)
                    }
                }
            }
        }
    }
}

/// On Linux there is one way to capture; the Windows choices have no
/// counterpart, so they are accepted and ignored.
#[cfg(target_os = "linux")]
pub fn create_capture(
    compatible: bool,
    narrow: bool,
    etw: bool,
    npcap: bool,
) -> Result<Box<dyn CaptureBackend>> {
    tracing::info!(
        compatible,
        narrow,
        etw,
        npcap,
        "capturing through AF_PACKET"
    );
    Ok(Box::new(unix_backend::UnixBackend::new()?))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// An Ethernet frame holding one IPv4 UDP datagram from `source` whose IP
    /// packet claims `ip_len` bytes, with the IP flags/fragment field `frag`.
    fn ipv4_frame(source: u16, ip_len: u16, frag: u16) -> Vec<u8> {
        let mut frame = vec![0u8; 12];
        frame.extend_from_slice(&0x0800u16.to_be_bytes());
        let mut ip = vec![0u8; 20];
        ip[0] = 0x45;
        ip[2..4].copy_from_slice(&ip_len.to_be_bytes());
        ip[6..8].copy_from_slice(&frag.to_be_bytes());
        ip[9] = 17;
        frame.extend_from_slice(&ip);
        frame.extend_from_slice(&source.to_be_bytes());
        frame.extend_from_slice(&[0x12, 0x34, 0, 0, 0, 0]);
        frame
    }

    #[test]
    fn a_game_datagram_too_big_for_the_path_is_merged() {
        // Two of the login reply's 1,228-byte datagrams in one packet.
        assert!(is_merged_datagram(&ipv4_frame(PORT_RANGE.0, 2428, 0)));
        assert!(is_merged_datagram(&ipv4_frame(PORT_RANGE.1, 8428, 0x4000)));
    }

    #[test]
    fn ordinary_and_unrelated_packets_are_not() {
        // A full-size game datagram on its own.
        assert!(!is_merged_datagram(&ipv4_frame(PORT_RANGE.0, 1228, 0)));
        // The client's own traffic, or anything else, however big.
        assert!(!is_merged_datagram(&ipv4_frame(55584, 2428, 0)));
        // An IP fragment says nothing about merging.
        assert!(!is_merged_datagram(&ipv4_frame(PORT_RANGE.0, 2428, 0x2000)));
        assert!(!is_merged_datagram(&ipv4_frame(PORT_RANGE.0, 2428, 0x00B9)));
        // Not UDP, not IP, or too short to tell.
        let mut tcp = ipv4_frame(PORT_RANGE.0, 2428, 0);
        tcp[23] = 6;
        assert!(!is_merged_datagram(&tcp));
        assert!(!is_merged_datagram(&[0u8; 20]));
        assert!(!is_merged_datagram(&[]));
    }

    #[test]
    fn ipv6_counts_its_fixed_header() {
        let mut frame = vec![0u8; 12];
        frame.extend_from_slice(&0x86DDu16.to_be_bytes());
        let mut ip = vec![0u8; 40];
        ip[0] = 0x60;
        ip[4..6].copy_from_slice(&2388u16.to_be_bytes());
        ip[6] = 17;
        frame.extend_from_slice(&ip);
        frame.extend_from_slice(&PORT_RANGE.0.to_be_bytes());
        frame.extend_from_slice(&[0; 6]);
        assert!(is_merged_datagram(&frame));
        frame[18..20].copy_from_slice(&1000u16.to_be_bytes());
        assert!(!is_merged_datagram(&frame));
    }

    #[cfg(windows)]
    struct MockBackend {
        frames: Vec<CapturedFrame>,
    }

    #[cfg(windows)]
    impl CaptureBackend for MockBackend {
        fn next_packet(&mut self, _timeout: Duration) -> Result<Option<CapturedFrame>> {
            if self.frames.is_empty() {
                return Err(CaptureError::CaptureClosed);
            }
            Ok(Some(self.frames.remove(0)))
        }
    }

    #[cfg(windows)]
    #[test]
    fn merged_capture_keeps_each_datagram_once_across_sources() {
        let client_to_server = ipv4_frame(PORT_RANGE.0, 200, 0);
        let server_to_client = ipv4_frame(PORT_RANGE.1, 200, 0);
        let mut merged = MergedBackend::new(vec![
            Box::new(MockBackend {
                frames: vec![CapturedFrame::plain(client_to_server.clone())],
            }),
            Box::new(MockBackend {
                frames: vec![
                    CapturedFrame::plain(client_to_server.clone()),
                    CapturedFrame::plain(server_to_client.clone()),
                ],
            }),
        ])
        .unwrap();

        let mut frames = Vec::new();
        loop {
            match merged.next_packet(Duration::from_millis(500)) {
                Ok(Some(frame)) => frames.push(frame.data),
                Ok(None) => continue,
                Err(_) => break,
            }
        }
        frames.sort();
        let mut expected = vec![client_to_server, server_to_client];
        expected.sort();
        assert_eq!(frames, expected);
    }
}
