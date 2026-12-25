// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! The planner's goals: one JSON document per account, which the page
//! writes and checks. Kept by UID, as the page's account token changes when
//! the account's first snapshot is deleted. Plan files, which carry goals
//! between accounts, are written and checked by the page too.

use serde::Serialize;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::{DialogExt, FileDialogBuilder};

use crate::snapshots::{SnapshotError, Storage};

pub(crate) fn key(uid: u64) -> String {
    format!("planner:{uid}")
}

/// The account's planner; `None` before its first save.
#[tauri::command]
pub async fn planner_data(
    storage: State<'_, Storage>,
    uid: u64,
) -> Result<Option<String>, SnapshotError> {
    storage.read_setting(&key(uid))
}

#[tauri::command]
pub async fn save_planner_data(
    storage: State<'_, Storage>,
    uid: u64,
    data: String,
) -> Result<(), SnapshotError> {
    storage.set_setting(&key(uid), &data)?;
    tracing::info!(bytes = data.len(), "planner saved");
    Ok(())
}

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "camelCase")]
pub enum PlanFileError {
    /// The picked file could not be read.
    Read(String),
    Save(String),
}

fn json_dialog(app: &AppHandle) -> FileDialogBuilder<tauri::Wry> {
    let dialog = app.dialog().file().add_filter("JSON", &["json"]);
    match app.get_webview_window("main") {
        Some(window) => dialog.set_parent(&window),
        None => dialog,
    }
}

/// Asks for a plan file: its text, which the page checks; `None` when the user cancels.
#[tauri::command]
pub async fn read_plan_file(app: AppHandle) -> Result<Option<String>, PlanFileError> {
    let Some(picked) = json_dialog(&app).blocking_pick_file() else {
        return Ok(None);
    };
    let bytes = picked
        .into_path()
        .map_err(|err| PlanFileError::Read(err.to_string()))
        .and_then(|path| std::fs::read(path).map_err(|err| PlanFileError::Read(err.to_string())))?;
    tracing::info!(bytes = bytes.len(), "plan file read");
    let text = String::from_utf8_lossy(&bytes);
    Ok(Some(
        text.strip_prefix('\u{feff}').unwrap_or(&text).to_owned(),
    ))
}

/// Saves a plan file where the user picks; its path, or `None` when they cancel.
#[tauri::command]
pub async fn export_plan_file(
    app: AppHandle,
    data: String,
    file_name: String,
) -> Result<Option<String>, PlanFileError> {
    let Some(picked) = json_dialog(&app)
        .set_file_name(&file_name)
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let path = picked
        .into_path()
        .map_err(|err| PlanFileError::Save(err.to_string()))?;
    std::fs::write(&path, &data).map_err(|err| PlanFileError::Save(err.to_string()))?;
    tracing::info!(bytes = data.len(), "plan file exported");
    Ok(Some(path.display().to_string()))
}
