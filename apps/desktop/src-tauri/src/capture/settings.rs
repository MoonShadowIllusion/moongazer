// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Auto sync's settings, kept in the database because the app reads them
//! before the page loads. Stored as JSON values.

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};

use super::service::AutoSync;
use crate::snapshots::{SnapshotError, Storage};

/// Starts auto sync with the app. Off by default: it asks for elevation.
const AUTO_START: &str = "sync.autoStart";
/// Captures with raw sockets, set once a PC turned out to need it.
const COMPATIBLE: &str = "sync.compatibleCapture";
/// Has pktmon capture on the network interfaces only, set once a PC lost a
/// login to the copies the components stacked on them report.
const NARROW: &str = "sync.narrowCapture";
const ETW: &str = "sync.etwCapture";
/// The way of capturing the player picked; `auto` when never picked.
const METHOD: &str = "sync.captureMethod";
/// Reads the wish history when the game's history opens. Off by default: it
/// sends the game's key to the game's API.
const WISH_AUTO_READ: &str = "wishes.autoRead";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncSettings {
    auto_start: bool,
    wish_auto_read: bool,
    capture_method: Method,
    npcap_installed: bool,
    /// Npcap captures only with administrator rights on this PC.
    npcap_admin_only: bool,
}

/// How to capture. `Auto` starts on pktmon and moves on its own when a PC
/// needs it; the others stay where the player put them.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Method {
    #[default]
    Auto,
    Pktmon,
    /// Raw sockets, or pktmon's ETW path when they bring nothing.
    Compatible,
    Npcap,
}

fn read_method(storage: &Storage) -> Method {
    storage
        .setting(METHOD)
        .and_then(|value| serde_json::from_str(&value).ok())
        .unwrap_or_default()
}

pub fn capture_method(app: &AppHandle) -> Method {
    read_method(&app.state::<Storage>())
}

fn flag(app: &AppHandle, key: &str) -> bool {
    app.state::<Storage>().setting(key).as_deref() == Some("true")
}

pub fn auto_start(app: &AppHandle) -> bool {
    flag(app, AUTO_START)
}

pub fn compatible_capture(app: &AppHandle) -> bool {
    flag(app, COMPATIBLE)
}

pub fn wish_auto_read(app: &AppHandle) -> bool {
    flag(app, WISH_AUTO_READ)
}

pub fn set_compatible_capture(app: &AppHandle, on: bool) {
    if let Err(err) = app
        .state::<Storage>()
        .set_setting(COMPATIBLE, &on.to_string())
    {
        tracing::error!(error = ?err, "saving the compatible capture setting failed");
    }
}

pub fn narrow_capture(app: &AppHandle) -> bool {
    flag(app, NARROW)
}

pub fn set_narrow_capture(app: &AppHandle, on: bool) {
    if let Err(err) = app.state::<Storage>().set_setting(NARROW, &on.to_string()) {
        tracing::error!(error = ?err, "saving the narrow capture setting failed");
    }
}

pub fn etw_capture(app: &AppHandle) -> bool {
    flag(app, ETW)
}

pub fn set_etw_capture(app: &AppHandle, on: bool) {
    if let Err(err) = app.state::<Storage>().set_setting(ETW, &on.to_string()) {
        tracing::error!(error = ?err, "saving the ETW capture setting failed");
    }
}

#[tauri::command]
pub fn sync_settings(storage: State<'_, Storage>) -> SyncSettings {
    SyncSettings {
        auto_start: storage.setting(AUTO_START).as_deref() == Some("true"),
        wish_auto_read: storage.setting(WISH_AUTO_READ).as_deref() == Some("true"),
        capture_method: read_method(&storage),
        npcap_installed: super::backend::npcap_installed(),
        npcap_admin_only: super::backend::npcap_admin_only(),
    }
}

#[tauri::command]
pub fn set_capture_method(
    storage: State<'_, Storage>,
    sync: State<'_, AutoSync>,
    method: Method,
) -> Result<(), SnapshotError> {
    let value = serde_json::to_string(&method).expect("a unit variant serializes");
    storage.set_setting(METHOD, &value)?;
    sync.set_method(method);
    Ok(())
}

#[tauri::command]
pub fn set_sync_auto_start(storage: State<'_, Storage>, on: bool) -> Result<(), SnapshotError> {
    storage.set_setting(AUTO_START, &on.to_string())
}

#[tauri::command]
pub fn set_wish_auto_read(
    storage: State<'_, Storage>,
    sync: State<'_, AutoSync>,
    on: bool,
) -> Result<(), SnapshotError> {
    storage.set_setting(WISH_AUTO_READ, &on.to_string())?;
    sync.set_wish_auto_read(on);
    Ok(())
}
