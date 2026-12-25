// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! What the app needs from the platform on Linux: native dialogs without the
//! webview, the system language, and the game process scan. The Windows
//! implementation lives in `win.rs` and its submodules; both expose the same
//! small surface to the rest of the app.

use std::process::{Command, Stdio};

/// A process [`find_process`] found.
pub struct Running {
    /// The name it was asked for under.
    pub name: String,
    /// When it started, in Unix milliseconds.
    pub started_ms: Option<u64>,
}

/// The first running process whose executable or command name is one of the
/// ASCII `names` (case-insensitive). The game is a Windows binary even under
/// Wine/Proton, where the visible name is the .exe's.
pub fn find_process(names: &[&str], _list: &mut Vec<u64>) -> Option<Running> {
    let wanted: Vec<String> = names.iter().map(|name| name.to_ascii_lowercase()).collect();
    let entries = std::fs::read_dir("/proc").ok()?;
    for entry in entries.flatten() {
        let Some(pid) = entry
            .file_name()
            .to_str()
            .and_then(|name| name.parse::<u32>().ok())
        else {
            continue;
        };
        let mut candidates: Vec<String> = Vec::new();
        if let Ok(comm) = std::fs::read_to_string(format!("/proc/{pid}/comm")) {
            candidates.push(comm.trim().to_owned());
        }
        if let Ok(exe) = std::fs::read_link(format!("/proc/{pid}/exe"))
            && let Some(name) = exe.file_name().and_then(|name| name.to_str())
        {
            candidates.push(name.to_owned());
        }
        if let Ok(cmdline) = std::fs::read(format!("/proc/{pid}/cmdline")) {
            // Only the program itself: an unrelated argument named YuanShen.exe
            // must not make this process look like the game.
            if let Some(arg) = cmdline.split(|byte| *byte == 0).next()
                && let Ok(arg) = std::str::from_utf8(arg)
                && let Some(name) = base_name(arg)
            {
                candidates.push(name.to_owned());
            }
        }
        for candidate in &candidates {
            let candidate = candidate.to_ascii_lowercase();
            if let Some(found) = wanted.iter().position(|name| *name == candidate) {
                return Some(Running {
                    name: names[found].to_owned(),
                    started_ms: process_started_ms(pid),
                });
            }
        }
    }
    None
}

/// The executable's file name from a command line argument. Wine passes
/// Windows paths, so both separators count.
fn base_name(arg: &str) -> Option<&str> {
    let arg = arg.trim_matches('"');
    arg.rsplit(['/', '\\'])
        .next()
        .filter(|name| !name.is_empty())
}

/// The process's start time as Unix milliseconds, from `/proc/<pid>/stat`
/// (field 22, clock ticks since boot) and `/proc/stat`'s boot time.
fn process_started_ms(pid: u32) -> Option<u64> {
    let stat = std::fs::read_to_string(format!("/proc/{pid}/stat")).ok()?;
    // The command name is in parentheses and may hold spaces and parentheses.
    let rest = stat.rsplit_once(')')?.1.trim_start();
    let started_ticks: u64 = rest.split_whitespace().nth(19)?.parse().ok()?;
    let boot = std::fs::read_to_string("/proc/stat").ok()?;
    let btime: u64 = boot
        .lines()
        .find_map(|line| line.strip_prefix("btime "))?
        .trim()
        .parse()
        .ok()?;
    // SAFETY: sysconf only reads a constant; no pointers are involved.
    let ticks = unsafe { libc::sysconf(libc::_SC_CLK_TCK) };
    let ticks = u64::try_from(ticks)
        .ok()
        .filter(|ticks| *ticks > 0)
        .unwrap_or(100);
    Some(btime.saturating_mul(1000) + started_ticks.saturating_mul(1000) / ticks)
}

/// Whether the desktop is showing Chinese. The page follows the system's
/// language when the user has not picked one.
pub fn system_is_chinese() -> bool {
    let value = std::env::var("LC_ALL")
        .or_else(|_| std::env::var("LC_MESSAGES"))
        .or_else(|_| std::env::var("LANG"))
        .unwrap_or_default();
    value.to_ascii_lowercase().starts_with("zh")
}

/// A native error dialog for startup failures, before or without a webview.
pub fn error_box(title: &str, message: &str) {
    let _ = show("--error", title, message, false);
}

/// A native yes/no question; true when the user picks yes.
#[allow(
    dead_code,
    reason = "the Windows build asks before installing WebView2"
)]
pub fn ask(title: &str, message: &str) -> bool {
    show("--yesno", title, message, true).unwrap_or(false)
}

fn show(flag: &str, title: &str, message: &str, question: bool) -> Option<bool> {
    // KDE ships kdialog; GNOME and most others have zenity. Either may be
    // missing on a minimal desktop, where the log is all that is left.
    for (program, args) in [
        (
            "kdialog",
            vec![
                flag.to_owned(),
                message.to_owned(),
                "--title".to_owned(),
                title.to_owned(),
            ],
        ),
        (
            "zenity",
            vec![
                if question { "--question" } else { "--error" }.to_owned(),
                "--text".to_owned(),
                message.to_owned(),
                "--title".to_owned(),
                title.to_owned(),
            ],
        ),
    ] {
        match Command::new(program)
            .args(args)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
        {
            Ok(status) => return Some(status.success()),
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => continue,
            Err(err) => {
                tracing::warn!(%err, program, "could not show a native dialog");
                return None;
            }
        }
    }
    tracing::error!(title, message, "no native dialog program is available");
    None
}

/// The Windows WebView2 visibility hint has no counterpart here; the page
/// already stops drawing when the window is hidden.
pub fn set_webview_visible(_window: &tauri::WebviewWindow, _visible: bool) {}

/// Windows Credential Manager has no counterpart here: nothing is kept.
pub mod credentials {
    use std::io;

    pub fn list(_prefix: &str) -> io::Result<Vec<(String, Vec<u8>)>> {
        Err(io::ErrorKind::Unsupported.into())
    }

    pub fn write(_target: &str, _secret: &[u8]) -> io::Result<()> {
        Err(io::ErrorKind::Unsupported.into())
    }

    pub fn remove(_target: &str) -> io::Result<()> {
        Err(io::ErrorKind::Unsupported.into())
    }
}
