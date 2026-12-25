// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Starting with Windows, into the tray or with the window: a value in the
//! user's Run key, which is the setting itself. Task Manager's startup page
//! turns a program off in a key of its own and leaves the Run value, so both
//! are read.

use std::ffi::OsStr;
use std::io;

use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use winreg::RegKey;
use winreg::enums::HKEY_CURRENT_USER;

/// The uninstaller removes both values (installer-hooks.nsh).
const RUN: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
const APPROVED: &str = r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";
/// Starts into the tray.
pub const FLAG: &str = "--autostart";

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Startup {
    Off,
    Tray,
    Window,
}

/// Whether Windows started the program into the tray; `args` include the program's own name.
pub fn launched<S: AsRef<OsStr>>(args: impl IntoIterator<Item = S>) -> bool {
    args.into_iter()
        .nth(1)
        .is_some_and(|arg| arg.as_ref() == FLAG)
}

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "camelCase")]
pub enum StartupError {
    Registry(String),
}

impl From<io::Error> for StartupError {
    fn from(err: io::Error) -> Self {
        Self::Registry(err.to_string())
    }
}

fn absent<T>(result: io::Result<T>) -> io::Result<Option<T>> {
    match result {
        Err(err) if err.kind() == io::ErrorKind::NotFound => Ok(None),
        other => other.map(Some),
    }
}

fn this_exe() -> io::Result<String> {
    let exe = crate::portable::app_exe()?;
    Ok(exe.to_str().ok_or(io::ErrorKind::InvalidData)?.to_owned())
}

fn command(exe: &str, tray: bool) -> String {
    if tray {
        format!(r#""{exe}" {FLAG}"#)
    } else {
        format!(r#""{exe}""#)
    }
}

/// What the Run value `run` does for `exe`; another copy's is off here.
fn parse(run: &str, exe: &str) -> Startup {
    if run.eq_ignore_ascii_case(&command(exe, true)) {
        Startup::Tray
    } else if run.eq_ignore_ascii_case(&command(exe, false)) {
        Startup::Window
    } else {
        Startup::Off
    }
}

/// Task Manager's "disabled" is an odd first byte.
fn vetoed(approved: &[u8]) -> bool {
    approved.first().is_some_and(|state| state & 1 == 1)
}

fn run_value(name: &str) -> io::Result<Option<String>> {
    absent(
        RegKey::predef(HKEY_CURRENT_USER)
            .open_subkey(RUN)
            .and_then(|key| key.get_value(name)),
    )
}

/// Forgets what Task Manager set; a program it has nothing on may start.
fn clear_approval(name: &str) -> io::Result<()> {
    absent(
        RegKey::predef(HKEY_CURRENT_USER)
            .open_subkey_with_flags(APPROVED, winreg::enums::KEY_SET_VALUE)
            .and_then(|key| key.delete_value(name)),
    )?;
    Ok(())
}

#[tauri::command]
pub fn start_with_windows(app: AppHandle) -> Result<Startup, StartupError> {
    let name = &app.config().identifier;
    let approved = absent(
        RegKey::predef(HKEY_CURRENT_USER)
            .open_subkey(APPROVED)
            .and_then(|key| key.get_raw_value(name)),
    )?;
    if approved.is_some_and(|value| vetoed(&value.bytes)) {
        return Ok(Startup::Off);
    }
    let exe = this_exe()?;
    Ok(run_value(name)?.map_or(Startup::Off, |run| parse(&run, &exe)))
}

#[tauri::command]
pub fn set_start_with_windows(app: AppHandle, startup: Startup) -> Result<(), StartupError> {
    let name = &app.config().identifier;
    let exe = this_exe()?;
    let user = RegKey::predef(HKEY_CURRENT_USER);
    if startup != Startup::Off {
        clear_approval(name)?;
        user.create_subkey(RUN)?
            .0
            .set_value(name, &command(&exe, startup == Startup::Tray))?;
    } else if run_value(name)?.is_some_and(|run| parse(&run, &exe) != Startup::Off) {
        user.open_subkey_with_flags(RUN, winreg::enums::KEY_SET_VALUE)?
            .delete_value(name)?;
        clear_approval(name)?;
    }
    tracing::info!(?startup, "starting with Windows set");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_flag_in_first_place_starts_into_the_tray() {
        assert!(launched(["App.exe", FLAG]));
        assert!(!launched(["App.exe"]));
        assert!(!launched(["App.exe", "--other", FLAG]));
    }

    #[test]
    fn the_run_value_says_how_this_copy_starts() {
        let exe = r"C:\Apps\Moongazer.exe";
        for startup in [Startup::Tray, Startup::Window] {
            let run = command(exe, startup == Startup::Tray).to_lowercase();
            assert_eq!(parse(&run, exe), startup);
            assert_eq!(parse(&run, r"D:\Moongazer.exe"), Startup::Off);
        }
    }

    #[test]
    fn task_manager_can_turn_it_off() {
        assert!(vetoed(&[3, 0, 0, 0]));
        assert!(!vetoed(&[2, 0, 0, 0]));
        assert!(!vetoed(&[]));
    }
}
