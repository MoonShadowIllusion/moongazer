// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Running the whole app elevated, the only way the app gets an
//! administrator's rights: the in-game actions need them (Windows keeps a
//! program that is not elevated from sending input to the game, which runs
//! elevated), and so does sync through pktmon, whose capture mode gets the
//! app's rights. The app restarts itself elevated when one of them is used,
//! which asks the user, or, once they allowed it, goes through the app's
//! grant (see `capture::grant`): a task that runs a copy in Program Files
//! without asking. With the grant, every start goes that way: the exe the
//! user starts only starts the task. An update refreshes the copy while the
//! app runs elevated, so that it does not ask again.
//!
//! The copy stands for the exe the user has ([`origin`]): its data beside it,
//! its updates and its start with Windows. Windows keeps the elevated app and
//! a start that is not elevated from finding each other the single-instance
//! plugin's way, so that start hands its arguments over itself.

use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::capture::grant::{self, Grant, Job, REVOKE_ARG, State, TRAY};
use crate::capture::service::{AutoSync, Phase};
use crate::snapshots::Storage;
use crate::win::{self, ElevateError};

/// Allows the app to run elevated without asking: `--authorize-app <identifier>`.
const AUTHORIZE_ARG: &str = "--authorize-app";
/// The same, only when this user allowed it before: after an update,
/// `--refresh-app <identifier>`. The installer runs it too.
const REFRESH_ARG: &str = "--refresh-app";
/// `--after <pid>`: an elevated restart waits for the app it replaces to exit.
const AFTER_ARG: &str = "--after";
/// The page to open after an elevated restart, for the page to take once.
const RESUME: &str = "app.resumePage";
/// Sync starts after an elevated restart, once.
const RESUME_SYNC: &str = "app.resumeSync";
/// After the prompt: copying this exe, also from a slow disk.
const AUTHORIZE_WAIT: Duration = Duration::from_secs(120);
/// For the app this restart replaces to close.
const REPLACED_WAIT: Duration = Duration::from_secs(15);
/// What the single-instance plugin's second instance sends (cwd and
/// arguments, each after a NUL) and the names it finds the first one by.
const PLUGIN_DATA: usize = 1543;

/// `AllowSetForegroundWindow`'s "any process".
const ASFW_ANY: u32 = u32::MAX;

const EXIT_ARGUMENTS: i32 = 2;
const EXIT_FAILED: i32 = 4;

#[derive(Serialize, Deserialize)]
struct Origin {
    exe: PathBuf,
}

static ORIGIN_EXE: OnceLock<Option<PathBuf>> = OnceLock::new();

/// Authorizes the app when the command line asks for it, returning the exit
/// code; `None` for a normal start. Runs elevated, from the exe the user has.
pub fn run_if_asked() -> Option<i32> {
    let mut args = std::env::args_os().skip(1);
    let mode = args.next()?;
    if mode != AUTHORIZE_ARG && mode != REFRESH_ARG {
        return None;
    }
    win::capture::load_dlls_from_system32();
    // Not elevated, it could only fail halfway.
    if !win::grant::elevated() {
        return Some(EXIT_FAILED);
    }
    let (Some(identifier), None) = (
        args.next().and_then(|arg| arg.into_string().ok()),
        args.next(),
    ) else {
        return Some(EXIT_ARGUMENTS);
    };
    if !grant::valid_identifier(&identifier) {
        return Some(EXIT_ARGUMENTS);
    }
    if mode == REFRESH_ARG
        && !Grant::elevated(&identifier, Job::App).is_ok_and(|grant| grant.exists())
    {
        return Some(0);
    }
    let authorized = authorize_here(&identifier);
    Some(authorized.map_or(EXIT_FAILED, |()| 0))
}

/// Elevated: allows the app to run elevated without asking, with this exe as
/// the one the user starts.
fn authorize_here(identifier: &str) -> anyhow::Result<()> {
    let exe = std::env::current_exe()?;
    grant::authorize(identifier, &serde_json::to_vec(&Origin { exe })?)
}

/// The exe the user starts, when this process is the elevated copy that the
/// app's grant runs; set by [`hand_off`].
pub fn origin() -> Option<&'static Path> {
    ORIGIN_EXE.get().and_then(Option::as_deref)
}

/// Reads where the copy came from, when this exe is the app's copy. Its folder
/// is locked, so what it holds was written elevated.
fn read_origin(identifier: &str) -> Option<PathBuf> {
    let grant = Grant::elevated(identifier, Job::App).ok()?;
    let this = fs::canonicalize(std::env::current_exe().ok()?).ok()?;
    if this != fs::canonicalize(grant.exe().ok()?).ok()? {
        return None;
    }
    let origin: Origin =
        serde_json::from_slice(&fs::read(grant.dir().ok()?.join(grant::ORIGIN)).ok()?).ok()?;
    Some(origin.exe)
}

fn plugin_names(identifier: &str) -> [String; 3] {
    ["sic", "siw", "sim"].map(|end| format!("{identifier}-{end}"))
}

/// Before anything of the app runs. Elevated, it notes whether it is the copy
/// and waits for the app an elevated restart replaces. Not elevated, it hands
/// this start over to the app running elevated, or to the app's task when the
/// user allowed that. `Some(exit code)` when this process is done.
pub fn hand_off(identifier: &str) -> Option<i32> {
    let replacing = wait_for_replaced();
    if win::grant::elevated() {
        let _ = ORIGIN_EXE.set(read_origin(identifier));
        return None;
    }
    let _ = ORIGIN_EXE.set(None);
    let [class, title, mutex] = plugin_names(identifier);
    if win::instance::held_above(&mutex) {
        let mut data = std::env::current_dir()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
        for arg in std::env::args_os() {
            data.push('\0');
            data.push_str(&arg.to_string_lossy());
        }
        if !win::instance::send_copydata(&class, &title, PLUGIN_DATA, data.as_bytes()) {
            tracing::warn!("the app running elevated did not take this start");
        }
        // A second app next to it would share its webview data.
        return Some(0);
    }
    // A development build changes with every build: allowing each would ask
    // every time.
    if cfg!(debug_assertions) {
        return None;
    }
    let args: Vec<OsString> = std::env::args_os().skip(1).collect();
    let tray = match args.as_slice() {
        _ if replacing => args.first().is_some_and(|arg| arg == crate::startup::FLAG),
        [] => false,
        [flag] if flag == crate::startup::FLAG => true,
        // The task carries no other arguments.
        _ => return None,
    };
    let grant = Grant::for_user(identifier)?;
    match grant.state().ok()? {
        State::Missing => return None,
        State::Ready => {}
        State::Outdated => {
            if let Err(err) = authorize(&grant, None) {
                if !matches!(err, ElevateError::Declined) {
                    tracing::warn!("allowing the app to run elevated again failed");
                }
                return None;
            }
        }
    }
    if !grant.protected() {
        tracing::warn!("the app's copy could be replaced; starting it the ordinary way");
        return None;
    }
    // A task's process may not take the front by itself; this start may, as
    // the one the user just opened.
    win::capture::allow_foreground(ASFW_ANY);
    match grant.run_task(tray.then_some(TRAY)) {
        Ok(()) => Some(0),
        Err(err) => {
            tracing::warn!(error = %err, "the app's task did not start");
            None
        }
    }
}

/// `--after <pid>`: waits for that app to exit, so that this one does not
/// find its single-instance lock or share its webview data with it; true
/// when asked to.
fn wait_for_replaced() -> bool {
    let args: Vec<OsString> = std::env::args_os().skip(1).collect();
    let (([flag, pid], _) | ([_, flag, pid], true)) = (
        args.as_slice(),
        args.first().is_some_and(|arg| arg == crate::startup::FLAG),
    ) else {
        return false;
    };
    let Some(pid) = pid
        .to_str()
        .and_then(|pid| pid.parse().ok())
        .filter(|_| flag == AFTER_ARG)
    else {
        return false;
    };
    if !win::instance::wait_for_exit(pid, REPLACED_WAIT) {
        tracing::warn!("the app this one replaces is still running");
    }
    true
}

/// Lets a start that is not elevated hand its arguments over (see
/// [`hand_off`]). Run elevated, after the single-instance plugin set up.
pub fn accept_starts(app: &AppHandle) {
    if !win::grant::elevated() {
        return;
    }
    let [class, title, _] = plugin_names(&app.config().identifier);
    if !win::instance::accept_copydata(&class, &title) {
        tracing::warn!("starts that are not elevated cannot reach the app");
    }
}

/// Copies the exe the user has and registers the app's tasks, through an
/// elevated [`AUTHORIZE_ARG`], which asks the user unless this app runs
/// elevated already.
fn authorize(grant: &Grant, owner: Option<isize>) -> Result<(), ElevateError> {
    let exe = crate::portable::app_exe().map_err(ElevateError::Failed)?;
    let parameters = format!("{AUTHORIZE_ARG} {}", grant.identifier());
    let process = win::capture::run_elevated(&exe, &parameters, owner)?;
    match win::capture::exit_code(&process.process, AUTHORIZE_WAIT) {
        Some(0) => Ok(()),
        code => Err(ElevateError::Failed(std::io::Error::other(format!(
            "allowing the app ended with {code:?}"
        )))),
    }
}

fn revoke(grant: &Grant, owner: Option<isize>) -> Result<(), ElevateError> {
    let exe = crate::portable::app_exe().map_err(ElevateError::Failed)?;
    let parameters = format!("{REVOKE_ARG} {} {}", grant.identifier(), Job::App.name());
    let process = win::capture::run_elevated(&exe, &parameters, owner)?;
    match win::capture::exit_code(&process.process, AUTHORIZE_WAIT) {
        Some(0) => Ok(()),
        code => Err(ElevateError::Failed(std::io::Error::other(format!(
            "removing the app's grant ended with {code:?}"
        )))),
    }
}

fn owner(app: &AppHandle) -> Option<isize> {
    app.get_webview_window("main")
        .and_then(|window| window.hwnd().ok())
        .map(|hwnd| hwnd.0 as isize)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Elevation {
    /// The app runs elevated now.
    elevated: bool,
    /// This user can run it elevated: an administrator whose elevation takes
    /// only a yes.
    available: bool,
    /// The app's grant, when it is on.
    grant: Option<GrantInfo>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GrantInfo {
    state: State,
    /// Only an administrator can replace the copy.
    protected: bool,
}

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "camelCase")]
pub enum ElevationError {
    /// This user cannot run the app elevated.
    Unavailable,
    /// The elevation prompt was answered no.
    Declined,
    /// Other programs can replace Program Files, or that cannot be told.
    Unprotected,
    /// A folder for the copy holds files that are not the grant's.
    Folder(String),
    Failed(String),
}

impl From<ElevateError> for ElevationError {
    fn from(err: ElevateError) -> Self {
        match err {
            ElevateError::Declined => Self::Declined,
            ElevateError::Failed(err) => Self::Failed(err.to_string()),
        }
    }
}

#[tauri::command]
pub async fn elevation_status(app: AppHandle) -> Elevation {
    let read = move || {
        let elevated = win::grant::elevated();
        let grant = Grant::for_app(&app.config().identifier);
        let info = grant.as_ref().and_then(|grant| match grant.state() {
            Ok(State::Missing) | Err(_) => None,
            Ok(state) => Some(GrantInfo {
                state,
                // Elevated, the check would test an administrator's rights.
                // Each start the user makes checks it before using the task.
                protected: elevated || grant.protected(),
            }),
        });
        Elevation {
            elevated,
            available: grant.is_some(),
            grant: info,
        }
    };
    // Compares two copies of the exe, tens of MB.
    tauri::async_runtime::spawn_blocking(read)
        .await
        .unwrap_or(Elevation {
            elevated: false,
            available: false,
            grant: None,
        })
}

/// On allows the app to run elevated without asking, then restarts it
/// elevated; off removes the tasks and the copy. Either asks the user once,
/// unless the app runs elevated.
#[tauri::command]
pub async fn set_elevation_grant(app: AppHandle, on: bool) -> Result<(), ElevationError> {
    let grant = Grant::for_app(&app.config().identifier).ok_or(ElevationError::Unavailable)?;
    let owner = owner(&app);
    if on {
        if let Some(folder) = grant
            .foreign_folder()
            .map_err(|err| ElevationError::Failed(format!("{err:#}")))?
        {
            return Err(ElevationError::Folder(
                folder.to_string_lossy().into_owned(),
            ));
        }
        // Elevated, the check would test an administrator's rights; each start
        // the user makes checks it before using the task.
        let elevated = win::grant::elevated();
        if !elevated && !grant.protected() {
            return Err(ElevationError::Unprotected);
        }
        tauri::async_runtime::spawn_blocking(move || authorize(&grant, owner))
            .await
            .map_err(|err| ElevationError::Failed(err.to_string()))??;
        tracing::info!("the app may run elevated without asking");
        if !elevated {
            let syncing = app
                .try_state::<AutoSync>()
                .is_some_and(|sync| sync.status().phase != Phase::Off);
            if syncing {
                let _ = app.state::<Storage>().set_setting(RESUME_SYNC, "true");
            }
            if let Err(err) = restart_through(&app) {
                let _ = app.state::<Storage>().set_setting(RESUME_SYNC, "");
                return Err(err);
            }
        }
        return Ok(());
    }
    tauri::async_runtime::spawn_blocking(move || revoke(&grant, owner))
        .await
        .map_err(|err| ElevationError::Failed(err.to_string()))??;
    tracing::info!("the app's grant was removed");
    Ok(())
}

/// Restarts the app elevated and has it open `page` (a route) and sync;
/// stays when the user says no.
#[tauri::command]
pub async fn restart_elevated(app: AppHandle, page: String) -> Result<(), ElevationError> {
    if win::grant::elevated() {
        return Ok(());
    }
    let storage = app.state::<Storage>();
    storage
        .set_setting(RESUME, &page)
        .map_err(|err| ElevationError::Failed(format!("{err:?}")))?;
    let restarting = app.clone();
    let restarted = tauri::async_runtime::spawn_blocking(move || restart_for_sync(&restarting))
        .await
        .map_err(|err| ElevationError::Failed(err.to_string()))?;
    if restarted.is_err() {
        let _ = storage.set_setting(RESUME, "");
    }
    restarted
}

/// Restarts the app elevated, which then starts sync; stays when the user
/// says no. Blocks while the prompt is up.
pub fn restart_for_sync(app: &AppHandle) -> Result<(), ElevationError> {
    let storage = app.state::<Storage>();
    storage
        .set_setting(RESUME_SYNC, "true")
        .map_err(|err| ElevationError::Failed(format!("{err:?}")))?;
    let restarted = restart(app);
    if restarted.is_err() {
        let _ = storage.set_setting(RESUME_SYNC, "");
    }
    restarted
}

/// After a restart for sync, once: whether it brought the app up elevated.
/// `None` when this start is not one.
pub fn take_resume_sync(app: &AppHandle) -> Option<bool> {
    let storage = app.state::<Storage>();
    if storage
        .setting(RESUME_SYNC)
        .is_none_or(|value| value != "true")
    {
        return None;
    }
    let _ = storage.set_setting(RESUME_SYNC, "");
    Some(win::grant::elevated())
}

fn restart(app: &AppHandle) -> Result<(), ElevationError> {
    let owner = owner(app);
    if let Some(grant) = Grant::for_user(&app.config().identifier) {
        // A grant others could replace is not used: the prompt below then.
        if let Ok(state @ (State::Ready | State::Outdated)) = grant.state()
            && grant.protected()
        {
            if state == State::Outdated {
                authorize(&grant, owner)?;
            }
            return restart_through(app);
        }
    } else if !win::grant::limited_admin() {
        return Err(ElevationError::Unavailable);
    }
    let exe = crate::portable::app_exe().map_err(|err| ElevationError::Failed(err.to_string()))?;
    let parameters = replacing_args(app).join(" ");
    win::capture::run_elevated_shown(&exe, &parameters, owner)?;
    app.exit(0);
    Ok(())
}

/// `--after <pid>` for a start that replaces this app, after the flag that
/// keeps it in the tray when this app's window is hidden, as Windows' start
/// of the app puts it.
fn replacing_args(app: &AppHandle) -> Vec<String> {
    let hidden = app
        .get_webview_window("main")
        .and_then(|window| window.is_visible().ok())
        == Some(false);
    let after = [AFTER_ARG.to_owned(), std::process::id().to_string()];
    if hidden {
        [vec![crate::startup::FLAG.to_owned()], after.to_vec()].concat()
    } else {
        after.to_vec()
    }
}

/// Hands over to the app's task: a start of the exe the user has waits for
/// this app to exit, then starts the task as any start does ([`hand_off`]).
fn restart_through(app: &AppHandle) -> Result<(), ElevationError> {
    let exe = crate::portable::app_exe().map_err(|err| ElevationError::Failed(err.to_string()))?;
    let next = std::process::Command::new(exe)
        .args(replacing_args(app))
        .spawn()
        .map_err(|err| ElevationError::Failed(err.to_string()))?;
    win::capture::allow_foreground(next.id());
    app.exit(0);
    Ok(())
}

/// The page an elevated restart was asked to open, once.
#[tauri::command]
pub fn take_resume_page(storage: tauri::State<'_, Storage>) -> Option<String> {
    let page = storage.setting(RESUME).filter(|page| !page.is_empty())?;
    let _ = storage.set_setting(RESUME, "");
    win::grant::elevated().then_some(page)
}

/// Running elevated: removes in the background the grants earlier versions
/// set up for the sync helper and the game's start, which nothing uses now.
/// One who had sync's on gets the app's instead, so that sync keeps starting
/// without asking.
pub fn clear_earlier_grants(app: &AppHandle) {
    if !win::grant::elevated() {
        return;
    }
    let identifier = app.config().identifier.clone();
    let cleared = std::thread::Builder::new()
        .name("moongazer-earlier-grants".to_owned())
        .spawn(move || {
            let synced = Grant::elevated(&identifier, Job::Sync).is_ok_and(|grant| grant.exists());
            let allowed = Grant::elevated(&identifier, Job::App).is_ok_and(|grant| grant.exists());
            if synced && !allowed {
                match authorize_here(&identifier) {
                    Ok(()) => tracing::info!("the app may run elevated in place of sync's grant"),
                    Err(err) => tracing::warn!(
                        error = %format!("{err:#}"),
                        "allowing the app in place of sync's grant failed"
                    ),
                }
            }
            for job in [Job::Sync, Job::Launch] {
                let there = Grant::elevated(&identifier, job)
                    .and_then(|grant| grant.dir())
                    .is_ok_and(|dir| dir.exists());
                if there {
                    match grant::revoke(&identifier, Some(job.name())) {
                        Ok(()) => tracing::info!(job = job.name(), "an earlier grant was removed"),
                        Err(err) => tracing::warn!(
                            job = job.name(),
                            error = %format!("{err:#}"),
                            "removing an earlier grant failed"
                        ),
                    }
                }
            }
        });
    if cleared.is_err() {
        tracing::warn!("removing earlier grants did not start");
    }
}

/// After an update put `exe` in place: running elevated, copies it for the
/// app's grant, so that the next start does not ask again. `exe` was written
/// by this process a moment ago.
pub fn refresh_grant(app: &AppHandle, exe: &Path) {
    let identifier = &app.config().identifier;
    if !win::grant::elevated()
        || !Grant::elevated(identifier, Job::App).is_ok_and(|grant| grant.exists())
    {
        return;
    }
    // A child of this process, so elevated too, and run from `exe`, which the
    // grant copies.
    let refreshed = std::process::Command::new(exe)
        .args([REFRESH_ARG, identifier])
        .status();
    match refreshed {
        Ok(status) if status.success() => tracing::info!("the app's grant was refreshed"),
        Ok(status) => tracing::warn!(%status, "refreshing the app's grant failed"),
        Err(err) => tracing::warn!(error = %err, "refreshing the app's grant did not start"),
    }
}
