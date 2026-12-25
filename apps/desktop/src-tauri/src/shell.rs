// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Opening links, folders and files in other programs. The app running
//! elevated (see `elevation`) has the desktop's Explorer open them, so that a
//! browser does not run elevated along with it.

use std::path::Path;

#[cfg(windows)]
fn elevated() -> bool {
    crate::win::grant::elevated()
}

pub fn open_url(url: impl AsRef<str>) -> Result<(), String> {
    let url = url.as_ref();
    #[cfg(windows)]
    if elevated() {
        return crate::win::shell::execute(url, "").map_err(|err| err.to_string());
    }
    tauri_plugin_opener::open_url(url, None::<&str>).map_err(|err| err.to_string())
}

pub fn open_path(path: &Path) -> Result<(), String> {
    #[cfg(windows)]
    if elevated() {
        return crate::win::shell::execute(&path.to_string_lossy(), "")
            .map_err(|err| err.to_string());
    }
    tauri_plugin_opener::open_path(path, None::<&str>).map_err(|err| err.to_string())
}

/// Shows a file in its folder.
pub fn reveal(path: &Path) -> Result<(), String> {
    #[cfg(windows)]
    if elevated() {
        let parameters = format!("/select,\"{}\"", path.to_string_lossy());
        return crate::win::shell::execute("explorer.exe", &parameters)
            .map_err(|err| err.to_string());
    }
    tauri_plugin_opener::reveal_item_in_dir(path).map_err(|err| err.to_string())
}
