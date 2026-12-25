// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Portable mode: every app directory, the webview data included, is kept in
//! `app-data` beside the executable. A `portable` file next to it turns this
//! on; so does being a Windows release build that no installer put there,
//! since the file is easily lost.
//!
//! The portable build updates itself by swapping its executable: Windows lets
//! a running program be renamed, but not overwritten or deleted.

use std::borrow::Cow;
use std::fs;
use std::io::{self, Cursor, copy};
use std::path::{Path, PathBuf};
use std::thread;
use std::time::Duration;

use anyhow::{Context, Result};
use tauri::utils::config::AppDirectoriesOverride;
use tauri::utils::platform::bundle_type;

use crate::snapshots::DB_FILE;

pub const MARKER: &str = "portable";
pub const DATA_DIR: &str = "app-data";

pub struct Mode {
    pub portable: bool,
    /// The portable build can replace its own executable: its folder is
    /// writable. Without that it only points to the download page.
    pub replaceable: bool,
}

#[derive(Debug, PartialEq, Eq)]
pub struct Portable {
    pub exe_dir: PathBuf,
    /// Whether the data is in `app-data` there, not where the installed build
    /// keeps it.
    pub data_beside: bool,
}

/// The exe the user starts. The elevated copy that the app's grant runs (see
/// `elevation`) stands in for it, so the data beside it, updates and starting
/// with Windows go by the one the user has.
pub fn app_exe() -> io::Result<PathBuf> {
    #[cfg(windows)]
    if let Some(origin) = crate::elevation::origin() {
        return Ok(origin.to_path_buf());
    }
    std::env::current_exe()
}

/// None for the installed build. `data_elsewhere`: the installed build's data
/// location is in use.
pub fn detect(data_elsewhere: bool) -> Option<Portable> {
    let exe = app_exe().ok()?;
    // The bundler writes the installer's type into the exe it packs; the
    // portable zip's exe has none. Neither has a development build.
    let standalone =
        cfg!(windows) && !cfg!(debug_assertions) && !tauri::is_dev() && bundle_type().is_none();
    locate(
        exe.parent()?,
        standalone,
        &std::env::temp_dir(),
        data_elsewhere,
    )
}

fn locate(exe_dir: &Path, standalone: bool, temp: &Path, data_elsewhere: bool) -> Option<Portable> {
    let marked = exe_dir.join(MARKER).is_file();
    (marked || standalone).then(|| Portable {
        exe_dir: exe_dir.to_path_buf(),
        data_beside: marked || belongs_beside(exe_dir, temp, data_elsewhere),
    })
}

/// Where the data of a copy without the marker goes. Data it already has, on
/// either side, must not seem lost.
fn belongs_beside(exe_dir: &Path, temp: &Path, data_elsewhere: bool) -> bool {
    if exe_dir.join(DATA_DIR).join(DB_FILE).is_file() {
        // With no other data, a folder that cannot be written is reported
        // rather than replaced by an empty one elsewhere.
        return !data_elsewhere || data_writable(exe_dir);
    }
    // Opened inside an archive, the exe runs from a temporary folder that is
    // deleted afterwards.
    !data_elsewhere && !inside(exe_dir, temp) && data_writable(exe_dir)
}

/// Both resolved first: the temporary folder may come as a short (8.3) path.
fn inside(dir: &Path, parent: &Path) -> bool {
    match (fs::canonicalize(dir), fs::canonicalize(parent)) {
        (Ok(dir), Ok(parent)) => dir.starts_with(parent),
        _ => false,
    }
}

/// Must run before the app is built: Tauri resolves its directories once.
pub fn apply<R: tauri::Runtime>(context: &mut tauri::Context<R>, exe_dir: &Path) {
    context.config_mut().app.app_directories_override =
        Some(AppDirectoriesOverride::Root(exe_dir.join(DATA_DIR)));
}

pub fn writable(dir: &Path) -> bool {
    let probe = dir.join(".moongazer-write-test");
    let ok = fs::write(&probe, b"").is_ok();
    // A leftover empty file does no harm.
    let _ = fs::remove_file(&probe);
    ok
}

/// Whether the data folder in `exe_dir` can be written, or, before the first
/// start, `exe_dir` itself. WebView2 fails with "the resource is in use"
/// (0x800700AA) on a data folder it cannot write.
pub fn data_writable(exe_dir: &Path) -> bool {
    let data = exe_dir.join(DATA_DIR);
    writable(if data.is_dir() { &data } else { exe_dir })
}

fn old_path(exe: &Path) -> PathBuf {
    exe.with_extension("exe.old")
}

/// Deletes the executable an update moved aside. It stays locked until the
/// old process has exited, which may be a moment after this one started.
pub fn remove_old_exe() {
    let Ok(exe) = app_exe() else {
        return;
    };
    let old = old_path(&exe);
    if !old.exists() {
        return;
    }
    thread::spawn(move || {
        for _ in 0..30 {
            if fs::remove_file(&old).is_ok() || !old.exists() {
                return;
            }
            thread::sleep(Duration::from_secs(1));
        }
        tracing::warn!("the previous executable could not be deleted");
    });
}

/// Puts the program in `package`, the portable zip, in place of `exe`; the
/// running file moves to `<exe>.old`. On failure it is put back. Auto sync
/// must be stopped first: its capture mode runs this executable.
pub fn replace_exe(exe: &Path, package: &[u8]) -> Result<()> {
    let new = exe.with_extension("exe.new");
    let old = old_path(exe);
    if let Err(err) = extract_exe(package, &new) {
        let _ = fs::remove_file(&new);
        return Err(err.context("unpacking the update"));
    }
    // From an earlier update, if its cleanup never ran.
    let _ = fs::remove_file(&old);
    if let Err(err) = fs::rename(exe, &old) {
        let _ = fs::remove_file(&new);
        return Err(err).context("moving the running program aside");
    }
    if let Err(err) = fs::rename(&new, exe) {
        let _ = fs::rename(&old, exe);
        let _ = fs::remove_file(&new);
        return Err(err).context("moving the update into place");
    }
    Ok(())
}

/// The package holds one program, `Moongazer/Moongazer.exe`, and the marker.
fn extract_exe(package: &[u8], to: &Path) -> Result<()> {
    let mut archive = zip::ZipArchive::new(Cursor::new(package))?;
    let name = archive
        .file_names()
        .filter_map(Result::ok)
        .find(|name| name.to_ascii_lowercase().ends_with(".exe"))
        .map(Cow::into_owned)
        .context("the package holds no program")?;
    let mut entry = archive.by_name(&name)?;
    let mut file = fs::File::create(to)?;
    copy(&mut entry, &mut file)?;
    file.sync_all()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use std::io::Write;

    use zip::write::{SimpleFileOptions, ZipWriter};

    use super::*;

    fn package(entries: &[(&str, &[u8])]) -> Vec<u8> {
        let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
        for (name, bytes) in entries {
            zip.start_file(*name, SimpleFileOptions::default()).unwrap();
            zip.write_all(bytes).unwrap();
        }
        zip.finish().unwrap().into_inner()
    }

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("moongazer-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn the_program_is_swapped_and_the_old_one_kept_aside() {
        let dir = temp_dir("swap");
        let exe = dir.join("Moongazer.exe");
        fs::write(&exe, b"old").unwrap();
        let zip = package(&[
            ("Moongazer/portable", b"marker"),
            ("Moongazer/Moongazer.exe", b"new"),
        ]);
        replace_exe(&exe, &zip).unwrap();
        assert_eq!(fs::read(&exe).unwrap(), b"new");
        assert_eq!(fs::read(dir.join("Moongazer.exe.old")).unwrap(), b"old");
        assert!(!dir.join("Moongazer.exe.new").exists());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_package_without_a_program_changes_nothing() {
        let dir = temp_dir("no-program");
        let exe = dir.join("Moongazer.exe");
        fs::write(&exe, b"old").unwrap();
        assert!(replace_exe(&exe, &package(&[("Moongazer/portable", b"marker")])).is_err());
        assert!(replace_exe(&exe, b"not a zip").is_err());
        assert_eq!(fs::read(&exe).unwrap(), b"old");
        assert!(!dir.join("Moongazer.exe.old").exists());
        fs::remove_dir_all(dir).unwrap();
    }

    /// `located(dir, ...)` with a temporary folder that is somewhere else.
    fn located(dir: &Path, standalone: bool, data_elsewhere: bool) -> Option<bool> {
        locate(dir, standalone, &dir.join("no-temp"), data_elsewhere).map(|found| {
            assert_eq!(found.exe_dir, dir);
            found.data_beside
        })
    }

    fn add_data(dir: &Path) {
        fs::create_dir_all(dir.join(DATA_DIR)).unwrap();
        fs::write(dir.join(DATA_DIR).join(DB_FILE), b"db").unwrap();
    }

    #[test]
    fn the_marker_always_keeps_the_data_beside() {
        let dir = temp_dir("marked");
        fs::write(dir.join(MARKER), b"").unwrap();
        for standalone in [false, true] {
            for data_elsewhere in [false, true] {
                assert_eq!(located(&dir, standalone, data_elsewhere), Some(true));
                let in_temp = locate(&dir, standalone, &dir, data_elsewhere);
                assert!(in_temp.is_some_and(|found| found.data_beside));
            }
        }
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn an_installed_or_development_build_is_not_portable() {
        let dir = temp_dir("installed");
        assert_eq!(located(&dir, false, false), None);
        add_data(&dir);
        assert_eq!(located(&dir, false, false), None);
        assert_eq!(located(&dir, false, true), None);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn without_the_marker_existing_data_stays_in_use() {
        let dir = temp_dir("unmarked");
        assert_eq!(located(&dir, true, false), Some(true));
        assert_eq!(located(&dir, true, true), Some(false));
        // A data folder without a database holds nothing to lose.
        fs::create_dir_all(dir.join(DATA_DIR)).unwrap();
        assert_eq!(located(&dir, true, true), Some(false));
        add_data(&dir);
        assert_eq!(located(&dir, true, true), Some(true));
        assert_eq!(located(&dir, true, false), Some(true));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn opened_inside_an_archive_the_data_goes_elsewhere() {
        let temp = temp_dir("archive");
        let dir = temp.join("Temp1_Moongazer.zip").join("Moongazer");
        fs::create_dir_all(&dir).unwrap();
        for data_elsewhere in [false, true] {
            let found = locate(&dir, true, &temp, data_elsewhere);
            assert!(found.is_some_and(|found| !found.data_beside));
        }
        fs::remove_dir_all(temp).unwrap();
    }

    #[test]
    fn a_folder_that_cannot_be_written_takes_no_new_data() {
        let root = temp_dir("unwritable");
        assert_eq!(located(&root.join("missing"), true, false), Some(false));
        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn a_folder_that_exists_is_writable() {
        let dir = temp_dir("writable");
        assert!(writable(&dir));
        assert!(!writable(&dir.join("missing")));
        fs::remove_dir_all(dir).unwrap();
    }
}
