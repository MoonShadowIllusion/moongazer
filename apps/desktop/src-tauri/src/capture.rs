// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Auto sync: capturing game traffic and turning it into account snapshots,
//! with Teyvat.me Capture's crates.
//!
//! Two processes of this same exe take part. The capture mode (`helper`),
//! started elevated unless Npcap captures without, only captures frames and
//! passes them on; the app
//! decodes them (`decoder`, on its own thread in `worker`) and decides what
//! to do (`service`).
//!
//! The linked crates log account data, the UID included, at info and warn:
//! `logging` keeps everything of theirs below error out of the log.

use std::time::{SystemTime, UNIX_EPOCH};

mod anecdotes;
#[expect(
    unsafe_code,
    reason = "the raw socket capture calls WinSock and IP Helper, the Npcap one wpcap.dll"
)]
mod backend;
mod carry;
mod causes;
mod collections;
mod commissions;
mod decoder;
mod events;
mod expeditions;
mod formulas;
mod furnishings;
#[cfg(windows)]
pub mod grant;
#[cfg(target_os = "linux")]
#[path = "capture/grant_unix.rs"]
pub mod grant;
#[cfg(windows)]
pub mod helper;
#[cfg(target_os = "linux")]
#[path = "capture/helper_unix.rs"]
pub mod helper;
mod ipc;
#[cfg(windows)]
pub mod link;
#[cfg(target_os = "linux")]
#[path = "capture/link_unix.rs"]
mod link;
pub(crate) mod map_live;
#[cfg(windows)]
pub mod npcap;
#[cfg(target_os = "linux")]
#[path = "capture/npcap_unix.rs"]
pub mod npcap;
mod pack;
#[cfg(test)]
mod replay;
pub mod service;
pub mod settings;
mod settle;
mod stall;
mod ugc_wishes;
mod wish_auto;
mod wish_keys;
mod wish_waits;
mod wishes;
mod worker;

pub use wishes::{ItemIds, Refresh};
pub use worker::THREAD_NAME as DECODER_THREAD;

/// Unix milliseconds.
fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| {
            u64::try_from(elapsed.as_millis()).unwrap_or(u64::MAX)
        })
}
