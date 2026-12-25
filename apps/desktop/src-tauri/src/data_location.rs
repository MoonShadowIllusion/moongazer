// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Where the installed build keeps its data, and a portable one whose data is
//! not beside it: the default folder, or a folder the user chose. The default
//! is `app-data` in the folder the installer recorded, but data already in
//! the local data folder stays there; with no install recorded, a portable
//! build's default is the local data folder. The choice is a file in the roaming
//! config folder, read before the app is built, since Tauri resolves its
//! directories once. A move runs in the next process, before the webview and
//! the database open the folder: the running app holds both open.

use std::ffi::OsString;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::thread;
use std::time::{Duration, Instant};

use anyhow::{Context, Result};
use serde::Serialize;
use tauri::utils::config::{AppDirectoriesOverride, BundleType};
use tauri::utils::platform::bundle_type;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

use crate::portable::DATA_DIR;
use crate::snapshots::DB_FILE;

/// The restarted app moves the data to the folder after this argument.
const MOVE_ARG: &str = "--move-data-to";
/// Holds the chosen folder; missing means the default one.
const POINTER: &str = "data-location";
/// Long enough for the previous process and its webview to let go of the files.
const WAIT_FOR_FILES: Duration = Duration::from_secs(30);

pub struct DataLocation {
    pub dir: PathBuf,
    default: PathBuf,
    /// False for data beside the executable.
    movable: bool,
}

impl DataLocation {
    /// A folder that stays where it is: `app-data` beside the executable.
    pub fn fixed(dir: PathBuf) -> Self {
        Self {
            default: dir.clone(),
            dir,
            movable: false,
        }
    }
}

/// The local data folder, Tauri's own, and the pointer file.
fn places(identifier: &str) -> Option<(PathBuf, PathBuf)> {
    let local = PathBuf::from(std::env::var_os("LOCALAPPDATA")?).join(identifier);
    let pointer = PathBuf::from(std::env::var_os("APPDATA")?)
        .join(identifier)
        .join(POINTER);
    Some((local, pointer))
}

/// The folder the installer last put this app in, as it recorded it. The NSIS
/// template's key is `Software\<publisher>\<productName>`; its default value,
/// the install folder, is shared by builds with other identifiers, so
/// installer-hooks.nsh adds a value named by the identifier.
#[cfg(windows)]
fn recorded_install_dir(config: &tauri::Config) -> Option<PathBuf> {
    let key = format!(
        r"Software\{}\{}",
        env!("MOONGAZER_PUBLISHER"),
        config.product_name.as_deref()?
    );
    let dir: String = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER)
        .open_subkey(key)
        .and_then(|key| key.get_value(&config.identifier))
        .ok()?;
    Some(PathBuf::from(dir)).filter(|dir| dir.is_absolute())
}

#[cfg(not(windows))]
fn recorded_install_dir(_config: &tauri::Config) -> Option<PathBuf> {
    None
}

/// The folder the installer put the app in. The exe may run from elsewhere: a
/// copy in Program Files run elevated, a copy the user made, or an older
/// install left on disk; so the installed build and a portable one go by the
/// installer's record, while that folder is there (it may have been moved
/// since). Otherwise the installed build goes by its own folder (`app_exe`,
/// the one the user starts); a development build has none.
fn install_dir(config: &tauri::Config, portable: bool) -> Option<PathBuf> {
    let installed = bundle_type() == Some(BundleType::Nsis);
    pick_install_dir(
        (installed || portable)
            .then(|| recorded_install_dir(config))
            .flatten(),
        installed,
        || Some(crate::portable::app_exe().ok()?.parent()?.to_path_buf()),
    )
}

fn pick_install_dir(
    recorded: Option<PathBuf>,
    installed: bool,
    exe_dir: impl FnOnce() -> Option<PathBuf>,
) -> Option<PathBuf> {
    recorded
        .filter(|dir| dir.is_dir())
        .or_else(|| installed.then(exe_dir).flatten())
}

/// `app-data` in the install folder, unless it has no data yet and cannot be
/// written (installed in Program Files, say: WebView2 fails there); else the
/// local data folder.
fn default_dir(install: Option<&Path>, local: &Path) -> PathBuf {
    install
        .filter(|dir| {
            dir.join(DATA_DIR).join(DB_FILE).is_file() || crate::portable::data_writable(dir)
        })
        .map_or_else(|| local.to_path_buf(), |dir| dir.join(DATA_DIR))
}

/// The folder the data is in before any move: the one the user chose, else
/// the local data folder while the data is there, or aside for a copy to
/// another drive, and not in the default one.
fn current(local: &Path, default: &Path, pointer: &Path) -> PathBuf {
    chosen(pointer).unwrap_or_else(|| {
        let held = local.join(DB_FILE).is_file() || with_suffix(local, ".moving").is_dir();
        if held && !default.join(DB_FILE).is_file() {
            local.to_path_buf()
        } else {
            default.to_path_buf()
        }
    })
}

/// The folder the user chose.
fn chosen(pointer: &Path) -> Option<PathBuf> {
    fs::read_to_string(pointer)
        .ok()
        .map(|text| PathBuf::from(text.trim()))
        .filter(|dir| dir.is_absolute())
}

/// Whether the user chose a folder, or the local data folder or the installed
/// build's `app-data` has data. Any build reads the installer's record here;
/// only a portable one acts on the answer.
pub fn in_use(config: &tauri::Config) -> bool {
    places(&config.identifier).is_some_and(|(local, pointer)| {
        used(&local, &pointer, recorded_install_dir(config).as_deref())
    })
}

/// A chosen folder counts even when its data is not there: its drive may be
/// unplugged.
fn used(local: &Path, pointer: &Path, install: Option<&Path>) -> bool {
    chosen(pointer).is_some()
        || local.join(DB_FILE).is_file()
        || install.is_some_and(|dir| dir.join(DATA_DIR).join(DB_FILE).is_file())
}

/// The folder in use, after the move the previous process asked for. A failed
/// move shows why and keeps the folder the data is in.
pub fn resolve<R: tauri::Runtime>(
    context: &mut tauri::Context<R>,
    portable: bool,
) -> Option<DataLocation> {
    let (local, pointer) = places(&context.config().identifier)?;
    let default = default_dir(install_dir(context.config(), portable).as_deref(), &local);
    let mut dir = current(&local, &default, &pointer);

    let target = move_target();
    if target.is_none() {
        recover(&dir);
    }
    if let Some(target) = target {
        // The lock goes once the new location is saved: a copy left aside
        // after that is not a move cut short.
        let moved = move_data(&dir, &target)
            .and_then(|lock| point_to(&pointer, &target, &default).map(|()| drop(lock)));
        match moved {
            Ok(()) => dir = target,
            Err(err) => crate::win::error_box(
                crate::text::text().app_name,
                &format!("{}\n{err:#}", crate::text::text().move_data_failed),
            ),
        }
    }
    if !same(&dir, &local) {
        context.config_mut().app.app_directories_override =
            Some(AppDirectoriesOverride::Root(dir.clone()));
    }
    Some(DataLocation {
        dir,
        default,
        movable: true,
    })
}

fn move_target() -> Option<PathBuf> {
    let mut args = std::env::args_os().skip_while(|arg| arg != MOVE_ARG);
    args.next()?;
    args.next().map(PathBuf::from)
}

fn point_to(pointer: &Path, dir: &Path, default: &Path) -> Result<()> {
    if same(dir, default) {
        return match fs::remove_file(pointer) {
            Err(err) if err.kind() != io::ErrorKind::NotFound => {
                Err(err).context("resetting the data location")
            }
            _ => Ok(()),
        };
    }
    if let Some(parent) = pointer.parent() {
        fs::create_dir_all(parent).context("saving the data location")?;
    }
    fs::write(pointer, dir.as_os_str().to_string_lossy().as_bytes())
        .context("saving the data location")
}

/// Moves `from` to `to`, or only switches when `to` has data of its own or
/// there is nothing to move yet. A copy to another drive gives its lock, to
/// hold until the new location is saved.
fn move_data(from: &Path, to: &Path) -> Result<Option<MoveLock>> {
    if to.join(DB_FILE).is_file() || !from.exists() {
        return Ok(None);
    }
    if to.exists() {
        fs::remove_dir(to).context("the new folder is not empty")?;
    }
    if let Some(parent) = to.parent() {
        fs::create_dir_all(parent).context("creating the new folder")?;
    }
    match retry(|| fs::rename(from, to)) {
        Err(err) if err.kind() == io::ErrorKind::CrossesDevices => copy_across(from, to).map(Some),
        moved => moved.map(|()| None).context("moving the data"),
    }
}

/// Another drive: copied, then deleted. Renamed aside first, which waits until
/// no file in it is open and keeps the app from finding a half-moved folder.
fn copy_across(from: &Path, to: &Path) -> Result<MoveLock> {
    let lock = move_lock(from).context("another move is under way")?;
    let aside = with_suffix(from, ".moving");
    let partial = with_suffix(to, ".partial");
    // Left by a copy that was cut short.
    let _ = fs::remove_dir_all(&partial);
    retry(|| fs::rename(from, &aside)).context("the data folder is still in use")?;
    let copied = copy_dir(&aside, &partial)
        .and_then(|()| fs::rename(&partial, to).context("putting the copy in place"));
    if let Err(err) = copied {
        let _ = fs::remove_dir_all(&partial);
        fs::rename(&aside, from).context("putting the data back")?;
        return Err(err.context("copying the data"));
    }
    if fs::remove_dir_all(&aside).is_err() {
        tracing::warn!("the old data folder could not be deleted");
    }
    Ok(lock)
}

const LOCK_SUFFIX: &str = ".moving.lock";

/// Held while the data is copied to another drive, and until the new location
/// is saved, so the app opened again meanwhile neither makes an empty database
/// in its place nor puts it back. Its file stays only when the copy was cut
/// short: that is how a `.moving` folder left after a finished move is told
/// apart.
struct MoveLock {
    file: fs::File,
    path: PathBuf,
}

impl Drop for MoveLock {
    fn drop(&mut self) {
        let _ = self.file.unlock();
        let _ = fs::remove_file(&self.path);
    }
}

fn move_lock(dir: &Path) -> io::Result<MoveLock> {
    let path = with_suffix(dir, LOCK_SUFFIX);
    let file = fs::OpenOptions::new()
        .create(true)
        .truncate(false)
        .write(true)
        .open(&path)?;
    match file.try_lock() {
        Ok(()) => Ok(MoveLock { file, path }),
        Err(fs::TryLockError::WouldBlock) => Err(io::ErrorKind::WouldBlock.into()),
        Err(fs::TryLockError::Error(err)) => Err(err),
    }
}

/// Puts back the data of a copy to another drive that was cut short (the PC
/// went off, say): it is still aside, its lock file is left, and the folder in
/// use has no database. While another process is still copying, this one shows
/// so and quits.
fn recover(dir: &Path) {
    let aside = with_suffix(dir, ".moving");
    if !aside.is_dir() || !with_suffix(dir, LOCK_SUFFIX).is_file() || dir.join(DB_FILE).is_file() {
        return;
    }
    let Ok(lock) = move_lock(dir) else {
        let text = crate::text::text();
        crate::win::error_box(text.app_name, text.move_data_under_way);
        std::process::exit(0);
    };
    // Without a database it holds nothing to keep, but it is not deleted.
    let replaced = with_suffix(dir, ".replaced");
    let _ = fs::remove_dir_all(&replaced);
    if dir.exists() && fs::rename(dir, &replaced).is_err() {
        tracing::warn!("a folder is in the way of the data being put back");
        // Kept, with its file, for the next start to try again.
        std::mem::forget(lock);
        return;
    }
    match fs::rename(&aside, dir) {
        Ok(()) => tracing::info!("the data of an unfinished move was put back"),
        Err(err) => {
            tracing::warn!(error = %err, "putting back the data of an unfinished move failed");
            std::mem::forget(lock);
        }
    }
}

fn copy_dir(from: &Path, to: &Path) -> Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_dir(&entry.path(), &target)?;
        } else {
            fs::copy(entry.path(), &target)?;
        }
    }
    Ok(())
}

/// Retries while the previous process (and its webview) still hold files.
fn retry(mut step: impl FnMut() -> io::Result<()>) -> io::Result<()> {
    let start = Instant::now();
    loop {
        match step() {
            Err(err)
                if err.kind() != io::ErrorKind::CrossesDevices
                    && start.elapsed() < WAIT_FOR_FILES =>
            {
                thread::sleep(Duration::from_millis(500));
            }
            done => return done,
        }
    }
}

fn with_suffix(path: &Path, suffix: &str) -> PathBuf {
    let mut name = OsString::from(path.as_os_str());
    name.push(suffix);
    PathBuf::from(name)
}

/// Windows paths ignore case and a trailing separator.
fn key(path: &Path) -> PathBuf {
    PathBuf::from(path.to_string_lossy().to_lowercase())
}

fn same(a: &Path, b: &Path) -> bool {
    key(a) == key(b)
}

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "camelCase")]
pub enum LocationError {
    NotMovable,
    Same,
    /// One folder is inside the other.
    Nested,
    NotEmpty,
    Unwritable,
    Failed(String),
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DataDir {
    dir: String,
    is_default: bool,
    movable: bool,
}

/// Where the database, logs and caches are.
#[tauri::command]
pub fn data_dir(location: State<'_, DataLocation>) -> DataDir {
    DataDir {
        dir: location.dir.display().to_string(),
        is_default: same(&location.dir, &location.default),
        movable: location.movable,
    }
}

/// A folder the data can go to, and whether it already has data of its own.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Plan {
    dir: String,
    existing: bool,
}

/// The default folder, or one the user picks (None when they cancel). A
/// picked folder with no data of its own gets a subfolder named like the
/// local data folder, so the data never spills into a drive's root.
#[tauri::command]
pub async fn plan_data_dir(
    app: AppHandle,
    location: State<'_, DataLocation>,
    default: bool,
) -> Result<Option<Plan>, LocationError> {
    if !location.movable {
        return Err(LocationError::NotMovable);
    }
    let dir = if default {
        location.default.clone()
    } else {
        let mut dialog = app
            .dialog()
            .file()
            .set_title(crate::text::text().pick_data_dir);
        if let Some(window) = app.get_webview_window("main") {
            dialog = dialog.set_parent(&window);
        }
        let Some(picked) = dialog.blocking_pick_folder() else {
            return Ok(None);
        };
        let picked = picked
            .into_path()
            .map_err(|err| LocationError::Failed(err.to_string()))?;
        if picked.join(DB_FILE).is_file() {
            picked
        } else {
            picked.join(&app.config().identifier)
        }
    };
    let existing = check(&location.dir, &dir)?;
    Ok(Some(Plan {
        dir: dir.display().to_string(),
        existing,
    }))
}

/// Whether `to` can take the data: true when it has data of its own.
fn check(current: &Path, to: &Path) -> Result<bool, LocationError> {
    if same(current, to) {
        return Err(LocationError::Same);
    }
    if key(to).starts_with(key(current)) || key(current).starts_with(key(to)) {
        return Err(LocationError::Nested);
    }
    if to.join(DB_FILE).is_file() {
        return Ok(true);
    }
    if fs::read_dir(to).is_ok_and(|mut entries| entries.next().is_some()) || to.is_file() {
        return Err(LocationError::NotEmpty);
    }
    let probe = to.ancestors().find(|dir| dir.is_dir());
    if !probe.is_some_and(crate::portable::writable) {
        return Err(LocationError::Unwritable);
    }
    Ok(false)
}

/// Restarts into `dir`, which a plan gave; the next process moves the data.
#[tauri::command]
pub fn move_data_dir(
    app: AppHandle,
    location: State<'_, DataLocation>,
    dir: String,
) -> Result<(), LocationError> {
    if !location.movable {
        return Err(LocationError::NotMovable);
    }
    let dir = PathBuf::from(dir);
    if !dir.is_absolute() {
        return Err(LocationError::Failed("not an absolute path".to_owned()));
    }
    check(&location.dir, &dir)?;
    tracing::info!("restarting to move the data");
    crate::update::relaunch(&app, &[MOVE_ARG.into(), dir.into_os_string()])
        .map_err(|err| LocationError::Failed(err.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("moongazer-location-{name}"));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("temp dir");
        dir
    }

    #[test]
    fn a_chosen_folder_or_data_in_the_local_one_is_in_use() {
        let root = temp("used");
        let (local, pointer) = (root.join("local"), root.join(POINTER));
        fs::create_dir_all(&local).expect("dir");
        assert!(!used(&local, &pointer, None));
        fs::write(local.join(DB_FILE), b"db").expect("db");
        assert!(used(&local, &pointer, None));
        fs::remove_file(local.join(DB_FILE)).expect("removed");
        let unplugged = root.join("unplugged");
        fs::write(&pointer, unplugged.to_string_lossy().as_bytes()).expect("pointer");
        assert!(used(&local, &pointer, None));
        fs::write(&pointer, b"not absolute").expect("pointer");
        assert!(!used(&local, &pointer, None));
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn the_installed_builds_data_is_in_use_for_a_portable_one() {
        let root = temp("used-install");
        let (local, pointer) = (root.join("local"), root.join(POINTER));
        let install = root.join("install");
        fs::create_dir_all(install.join(DATA_DIR)).expect("dir");
        assert!(!used(&local, &pointer, Some(&install)));
        fs::write(install.join(DATA_DIR).join(DB_FILE), b"db").expect("db");
        assert!(used(&local, &pointer, Some(&install)));
        // The portable build then goes to the same folder as the installed one.
        let default = default_dir(Some(&install), &local);
        assert_eq!(current(&local, &default, &pointer), install.join(DATA_DIR));
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn the_installers_record_wins_over_where_the_exe_runs() {
        let root = temp("record");
        let recorded = root.join("install");
        fs::create_dir_all(&recorded).expect("dir");
        let copy = root.join("copy");
        let exe_dir = || Some(copy.clone());
        for installed in [false, true] {
            assert_eq!(
                pick_install_dir(Some(recorded.clone()), installed, exe_dir),
                Some(recorded.clone())
            );
        }
        assert_eq!(pick_install_dir(None, true, exe_dir), exe_dir());
        // A portable or development build without a record has no install folder.
        assert_eq!(pick_install_dir(None, false, exe_dir), None);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_record_of_a_folder_that_is_gone_is_ignored() {
        let root = temp("record-gone");
        let moved = root.join("moved-away");
        let exe_dir = || Some(root.clone());
        assert_eq!(
            pick_install_dir(Some(moved.clone()), true, exe_dir),
            Some(root.clone())
        );
        assert_eq!(pick_install_dir(Some(moved), false, exe_dir), None);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn new_data_goes_to_the_default_folder_and_older_data_stays_put() {
        let root = temp("current");
        let local = root.join("local");
        let default = root.join("install").join(DATA_DIR);
        let pointer = root.join(POINTER);
        assert_eq!(current(&local, &default, &pointer), default);
        // Without data the local data folder is not kept.
        fs::create_dir_all(&local).expect("dir");
        assert_eq!(current(&local, &default, &pointer), default);
        fs::write(local.join(DB_FILE), b"db").expect("db");
        assert_eq!(current(&local, &default, &pointer), local);
        fs::create_dir_all(&default).expect("dir");
        fs::write(default.join(DB_FILE), b"db").expect("db");
        assert_eq!(current(&local, &default, &pointer), default);
        let picked = root.join("picked");
        fs::write(&pointer, picked.to_string_lossy().as_bytes()).expect("pointer");
        assert_eq!(current(&local, &default, &pointer), picked);
        // A portable build's default is the local data folder.
        assert_eq!(current(&local, &local, &root.join("none")), local);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn an_install_folder_that_cannot_be_written_leaves_the_local_one_the_default() {
        let root = temp("default-dir");
        let local = root.join("local");
        let install = root.join("install");
        fs::create_dir_all(&install).expect("dir");
        assert_eq!(default_dir(Some(&install), &local), install.join(DATA_DIR));
        assert_eq!(default_dir(None, &local), local);
        // A file where the folder should be cannot be written into.
        let blocked = root.join("blocked");
        fs::write(&blocked, b"").expect("file");
        assert_eq!(default_dir(Some(&blocked), &local), local);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_copy_from_the_local_folder_cut_short_is_put_back_there() {
        let root = temp("local-cut-short");
        let local = root.join("local");
        let default = root.join("install").join(DATA_DIR);
        let pointer = root.join(POINTER);
        let aside = with_suffix(&local, ".moving");
        fs::create_dir_all(&aside).expect("aside");
        fs::write(aside.join(DB_FILE), b"db").expect("db");
        fs::write(with_suffix(&local, LOCK_SUFFIX), b"").expect("lock file");
        let dir = current(&local, &default, &pointer);
        assert_eq!(dir, local);
        recover(&dir);
        assert_eq!(fs::read(local.join(DB_FILE)).expect("db"), b"db");
        assert!(!default.exists());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn moving_to_the_default_folder_forgets_the_choice() {
        let root = temp("to-default");
        let (local, default, pointer) =
            (root.join("local"), root.join("default"), root.join(POINTER));
        fs::create_dir_all(&local).expect("dir");
        fs::write(local.join(DB_FILE), b"db").expect("db");
        fs::write(&pointer, b"elsewhere").expect("pointer");
        move_data(&local, &default).expect("moved");
        point_to(&pointer, &default, &default).expect("pointed");
        assert!(!pointer.exists());
        assert_eq!(current(&local, &default, &pointer), default);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn moving_takes_the_whole_folder_along() {
        let root = temp("move");
        let from = root.join("from");
        fs::create_dir_all(from.join("logs")).expect("dirs");
        fs::write(from.join(DB_FILE), b"db").expect("db");
        fs::write(from.join("logs").join("a.log"), b"log").expect("log");
        let to = root.join("new").join("data");
        move_data(&from, &to).expect("moved");
        assert!(!from.exists());
        assert_eq!(
            fs::read(to.join("logs").join("a.log")).expect("log"),
            b"log"
        );
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn copying_to_another_drive_leaves_no_trace_behind() {
        let root = temp("copy");
        let from = root.join("from");
        fs::create_dir_all(from.join("logs")).expect("dirs");
        fs::write(from.join("logs").join("a.log"), b"log").expect("log");
        let to = root.join("to");
        copy_across(&from, &to).expect("copied");
        assert!(!from.exists());
        assert!(!with_suffix(&from, ".moving").exists());
        assert!(!with_suffix(&to, ".partial").exists());
        assert!(!with_suffix(&from, LOCK_SUFFIX).exists());
        assert_eq!(
            fs::read(to.join("logs").join("a.log")).expect("log"),
            b"log"
        );
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn the_data_of_a_copy_cut_short_is_put_back() {
        let root = temp("recover");
        let dir = root.join("data");
        let aside = with_suffix(&dir, ".moving");
        fs::create_dir_all(&aside).expect("aside");
        fs::write(aside.join(DB_FILE), b"db").expect("db");
        fs::create_dir_all(dir.join("logs")).expect("made meanwhile");
        // Left by a finished move whose old folder could not all be deleted.
        recover(&dir);
        assert!(!dir.join(DB_FILE).exists());
        // Cut short: its lock file is left.
        fs::write(with_suffix(&dir, LOCK_SUFFIX), b"").expect("lock file");
        recover(&dir);
        assert_eq!(fs::read(dir.join(DB_FILE)).expect("db"), b"db");
        assert!(!aside.exists());
        assert!(with_suffix(&dir, ".replaced").join("logs").is_dir());
        assert!(!with_suffix(&dir, LOCK_SUFFIX).exists());

        // A folder with a database of its own stays as it is.
        fs::create_dir_all(&aside).expect("aside");
        fs::write(with_suffix(&dir, LOCK_SUFFIX), b"").expect("lock file");
        fs::write(dir.join(DB_FILE), b"new").expect("db");
        recover(&dir);
        assert_eq!(fs::read(dir.join(DB_FILE)).expect("db"), b"new");
        assert!(aside.exists());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_folder_with_data_of_its_own_is_only_switched_to() {
        let root = temp("existing");
        let (from, to) = (root.join("from"), root.join("to"));
        for dir in [&from, &to] {
            fs::create_dir_all(dir).expect("dir");
            fs::write(dir.join(DB_FILE), b"db").expect("db");
        }
        move_data(&from, &to).expect("switched");
        assert!(from.join(DB_FILE).is_file());
        assert_eq!(check(&from, &to).ok(), Some(true));
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn check_refuses_the_same_nested_and_non_empty_folders() {
        let root = temp("check");
        let current = root.join("Current");
        fs::create_dir_all(&current).expect("dir");
        fs::write(root.join("stray.txt"), b"x").expect("file");
        // Windows ignores case and a trailing separator in paths; Unix does not.
        #[cfg(windows)]
        assert!(matches!(
            check(&current, &root.join("current\\")),
            Err(LocationError::Same)
        ));
        #[cfg(not(windows))]
        assert!(matches!(
            check(&current, &current),
            Err(LocationError::Same)
        ));
        assert!(matches!(
            check(&current, &current.join("x")),
            Err(LocationError::Nested)
        ));
        assert!(matches!(check(&current, &root), Err(LocationError::Nested)));
        let busy = root.join("busy");
        fs::create_dir_all(&busy).expect("dir");
        fs::write(busy.join("stray.txt"), b"x").expect("file");
        assert!(matches!(
            check(&current, &busy),
            Err(LocationError::NotEmpty)
        ));
        assert_eq!(
            check(&current, &root.join("fresh").join("data")).ok(),
            Some(false)
        );
        let _ = fs::remove_dir_all(&root);
    }
}
