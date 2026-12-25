// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Windows game discovery and launch. Only confirmed preferences reach the database.
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;

use crate::capture::service::GAME_PROCESSES;
use crate::snapshots::Storage;
use crate::win::{self, ElevateError, capture::Running};

mod start;

const KEY: &str = "game-launcher";
const CHANGED: &str = "launcher-changed";

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Client {
    Cn,
    Global,
}

impl Client {
    fn exe(self) -> &'static str {
        GAME_PROCESSES[self as usize]
    }

    fn matches(self, path: &Path) -> bool {
        path.is_absolute()
            && path.to_str().is_some_and(|p| !p.contains('\0'))
            && path
                .file_name()
                .is_some_and(|name| name.eq_ignore_ascii_case(self.exe()))
    }

    fn validate(self, path: &Path) -> Result<(), Error> {
        let data = match self {
            Self::Cn => "YuanShen_Data",
            Self::Global => "GenshinImpact_Data",
        };
        if !self.matches(path)
            || !path.is_file()
            || !path
                .with_file_name(data)
                .join("globalgamemanagers")
                .is_file()
            || !win::capture::is_game_binary(path)
            || !win::trust::verified_signer(path).is_some_and(|publisher| {
                [
                    "miHoYo Co.,Ltd.",
                    "miHoYo Co., Ltd.",
                    "COGNOSPHERE PTE. LTD.",
                ]
                .iter()
                .any(|name| publisher.eq_ignore_ascii_case(name))
            })
        {
            return Err(Error::InvalidGame);
        }
        Ok(())
    }
}

#[derive(Clone, Default, Serialize, Deserialize, PartialEq)]
struct Preference {
    path: Option<PathBuf>,
    silent: bool,
    // "Not now" also survives restarting Moongazer mid-game. No path is stored.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    skipped_run: Option<(u32, u64)>,
}

#[derive(Clone, Default, Serialize, Deserialize, PartialEq)]
struct Preferences {
    cn: Preference,
    global: Preference,
    // None on first use and in settings saved before Starward support.
    starward: Option<bool>,
}

impl Preferences {
    fn path(&self, client: Client) -> Option<&Path> {
        match client {
            Client::Cn => &self.cn,
            Client::Global => &self.global,
        }
        .path
        .as_deref()
    }

    fn load(storage: &Storage) -> Result<Self, Error> {
        match storage.read_setting(KEY).map_err(|_| Error::Storage)? {
            Some(json) => serde_json::from_str(&json).map_err(|_| Error::Corrupt),
            None => Ok(Self::default()),
        }
    }

    fn save(&self, storage: &Storage) -> Result<(), Error> {
        let json = serde_json::to_string(self).map_err(|_| Error::Storage)?;
        storage.set_setting(KEY, &json).map_err(|_| Error::Storage)
    }
}

#[derive(Clone, Default, Serialize, PartialEq)]
struct Detection {
    #[serde(skip)]
    process: Option<(u32, Option<u64>)>,
    #[serde(skip)]
    resolved: bool,
    // Keep a pending question even if the game closes while the window is hidden.
    candidate: Option<PathBuf>,
}

impl Detection {
    fn update(
        &mut self,
        found: Option<&Running>,
        client: Client,
        pref: &Preference,
        query: impl FnOnce(u32) -> Option<PathBuf>,
    ) {
        let process = found.map(|p| (p.pid, p.started_ms));
        if self.process != process {
            self.process = process;
            self.resolved = false;
            if process.is_some() {
                self.candidate = None;
            }
        }
        if let Some(p) = found
            && !self.resolved
            && !pref.silent
            && !p
                .started_ms
                .is_some_and(|at| pref.skipped_run == Some((p.pid, at)))
            && let Some(path) = query(p.pid).filter(|path| client.matches(path))
        {
            self.resolved = true;
            let same = pref
                .path
                .as_ref()
                .is_some_and(|old| old.as_os_str().eq_ignore_ascii_case(path.as_os_str()));
            self.candidate = (!same).then_some(path);
        }
    }
}

#[derive(Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    prefs: Preferences,
    cn: Detection,
    global: Detection,
    // Unknown until the first successful scan, or if the OS query fails.
    running: Option<bool>,
    // Unix milliseconds of the oldest game process still running.
    started_at: Option<u64>,
}

impl Status {
    fn observe(
        &mut self,
        processes: Option<&[Running]>,
        query: impl Fn(u32) -> Option<PathBuf>,
    ) -> bool {
        let before = (
            self.running,
            self.started_at,
            self.cn.clone(),
            self.global.clone(),
        );
        self.running = processes.map(|ps| !ps.is_empty());
        self.started_at = processes.and_then(|ps| ps.iter().filter_map(|p| p.started_ms).min());
        if let Some(ps) = processes {
            for (client, detection, pref) in [
                (Client::Cn, &mut self.cn, &self.prefs.cn),
                (Client::Global, &mut self.global, &self.prefs.global),
            ] {
                detection.update(
                    ps.iter().find(|p| p.name == client.exe()),
                    client,
                    pref,
                    &query,
                );
            }
        }
        before.0 != self.running
            || before.1 != self.started_at
            || before.2 != self.cn
            || before.3 != self.global
    }

    fn change(
        &mut self,
        client: Client,
        action: Action,
        picked: Option<PathBuf>,
    ) -> Result<(), Error> {
        let (pref, detection) = match client {
            Client::Cn => (&mut self.prefs.cn, &mut self.cn),
            Client::Global => (&mut self.prefs.global, &mut self.global),
        };
        match action {
            Action::Pick => {
                let path = picked.ok_or(Error::InvalidGame)?;
                client.validate(&path)?;
                pref.path = Some(path);
                pref.skipped_run = None;
            }
            Action::Clear => {
                pref.path = None;
                pref.skipped_run = None;
            }
            Action::SetSilent { silent } => {
                pref.silent = silent;
                pref.skipped_run = None;
                detection.resolved = false;
            }
            Action::Answer {
                candidate,
                save,
                silent,
            } => {
                // Never accept a path supplied by the page as a new executable.
                let path = detection
                    .candidate
                    .as_ref()
                    .filter(|p| **p == candidate)
                    .ok_or(Error::Changed)?;
                if save {
                    client.validate(path)?;
                    pref.path = Some(path.clone());
                    pref.skipped_run = None;
                } else {
                    pref.silent = silent;
                    pref.skipped_run = match detection.process {
                        Some((pid, Some(at))) if !silent => Some((pid, at)),
                        _ => None,
                    };
                }
            }
        }
        detection.candidate = None;
        Ok(())
    }
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Action {
    Pick,
    Clear,
    SetSilent {
        silent: bool,
    },
    Answer {
        candidate: PathBuf,
        save: bool,
        silent: bool,
    },
}

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "camelCase")]
pub enum Error {
    InvalidGame,
    Changed,
    Running,
    ScanFailed,
    Cancelled,
    Storage,
    Corrupt,
    Failed(String),
}

pub struct Launcher {
    status: Mutex<Option<Status>>,
    launching: Mutex<()>,
    retry_event: AtomicBool,
}

impl Launcher {
    pub fn new(storage: &Storage) -> Self {
        Self {
            status: Mutex::new(Preferences::load(storage).ok().map(|prefs| Status {
                prefs,
                ..Status::default()
            })),
            launching: Mutex::new(()),
            retry_event: AtomicBool::new(false),
        }
    }

    fn lock(&self) -> MutexGuard<'_, Option<Status>> {
        self.status.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn prefs(&self) -> Result<Preferences, Error> {
        let state = self.lock();
        Ok(state.as_ref().ok_or(Error::Storage)?.prefs.clone())
    }

    fn snapshot(&self, storage: &Storage, reset_corrupt: bool) -> Result<Status, Error> {
        let mut state = self.lock();
        if let Some(status) = &*state {
            return Ok(status.clone());
        }
        // Always retry the read. A transient error or a repaired value must
        // never be overwritten, even by a stale reset dialog.
        let prefs = match Preferences::load(storage) {
            Err(Error::Corrupt) if reset_corrupt => {
                let defaults = Preferences::default();
                defaults.save(storage)?;
                defaults
            }
            result => result?,
        };
        Ok(state
            .insert(Status {
                prefs,
                ..Status::default()
            })
            .clone())
    }

    fn notify(&self, changed: bool, emit: impl FnOnce() -> Result<(), tauri::Error>) {
        if changed || self.retry_event.load(Ordering::Relaxed) {
            let result = emit();
            self.retry_event.store(result.is_err(), Ordering::Relaxed);
            if let Err(err) = result {
                tracing::warn!(%err, "retrying launcher notification on the next scan");
            }
        }
    }

    fn configure(
        &self,
        storage: &Storage,
        client: Client,
        action: Action,
        picked: Option<PathBuf>,
    ) -> Result<(), Error> {
        let mut state = self.lock();
        let status = state.as_mut().ok_or(Error::Storage)?;
        let mut next = status.clone();
        let dismiss = matches!(action, Action::Answer { save: false, .. });
        next.change(client, action, picked)?;
        if next.prefs != status.prefs && next.prefs.save(storage).is_err() {
            // A full disk must not trap the user in a modal dialog.
            if dismiss {
                status.cn = next.cn;
                status.global = next.global;
            }
            return Err(Error::Storage);
        }
        *status = next;
        Ok(())
    }

    fn set_starward(&self, storage: &Storage, enabled: bool) -> Result<(), Error> {
        let mut state = self.lock();
        let prefs = &mut state.as_mut().ok_or(Error::Storage)?.prefs;
        let mut next = prefs.clone();
        next.starward = Some(enabled);
        next.save(storage)?;
        *prefs = next;
        Ok(())
    }
}

pub fn observe(app: &AppHandle, processes: Option<&[Running]>) {
    // Never stall the sync supervisor on a file picker, path check or DB write.
    let launcher = app.state::<Launcher>();
    let Ok(mut state) = launcher.status.try_lock() else {
        return;
    };
    let changed = state
        .as_mut()
        .is_some_and(|s| s.observe(processes, win::capture::image_path));
    drop(state);
    launcher.notify(changed, || app.emit(CHANGED, ()));
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LauncherView {
    #[serde(flatten)]
    status: Status,
    starward_available: bool,
}

#[tauri::command]
pub async fn launcher_status(
    launcher: State<'_, Launcher>,
    storage: State<'_, Storage>,
) -> Result<LauncherView, Error> {
    // Do not hold the launcher's lock during a shell lookup.
    let starward_available = tauri::async_runtime::spawn_blocking(win::starward::available)
        .await
        .unwrap_or(false);
    let status = launcher.snapshot(&storage, false)?;
    Ok(LauncherView {
        status,
        starward_available,
    })
}

#[tauri::command]
pub async fn reset_corrupt_launcher(
    launcher: State<'_, Launcher>,
    storage: State<'_, Storage>,
) -> Result<(), Error> {
    launcher.snapshot(&storage, true).map(drop)
}

#[tauri::command]
pub async fn set_starward(app: AppHandle, enabled: bool) -> Result<(), Error> {
    app.state::<Launcher>()
        .set_starward(&app.state::<Storage>(), enabled)
}

#[tauri::command]
pub async fn configure_game(app: AppHandle, client: Client, action: Action) -> Result<bool, Error> {
    let picked = if matches!(action, Action::Pick) {
        let mut dialog = app.dialog().file().add_filter(client.exe(), &["exe"]);
        if let Some(window) = app.get_webview_window("main") {
            dialog = dialog.set_parent(&window);
        }
        let Some(file) = dialog.blocking_pick_file() else {
            return Ok(false);
        };
        Some(file.into_path().map_err(|_| Error::InvalidGame)?)
    } else {
        None
    };
    app.state::<Launcher>()
        .configure(&app.state::<Storage>(), client, action, picked)?;
    Ok(true)
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum LaunchOutcome {
    Started,
    StarwardFailed,
}

// Keep the last process check adjacent to the shell call. Independent
// launchers don't participate in our lock and can still race Windows/UAC.
fn launch_checked(
    client: Client,
    preference: Option<bool>,
    is_running: impl FnOnce() -> Option<bool>,
    open: impl FnOnce() -> Result<u32, ElevateError>,
    available: impl FnOnce() -> bool,
    send: impl FnOnce(&str) -> bool,
) -> Result<LaunchOutcome, Error> {
    if is_running().ok_or(Error::ScanFailed)? {
        return Err(Error::Running);
    }
    let pid = open().map_err(|e| match e {
        ElevateError::Declined => Error::Cancelled,
        ElevateError::Failed(err) => Error::Failed(err.to_string()),
    })?;
    if preference == Some(false) || !available() {
        return Ok(LaunchOutcome::Started);
    }
    let region = match client {
        Client::Cn => "hk4e_cn",
        Client::Global => "hk4e_global",
    };
    // Starward parses a signed Int32. Omitting the PID or sending zero
    // could attach the timer to a different game process.
    if pid == 0
        || pid > i32::MAX as u32
        || !send(&format!("starward://playtime/{region}?pid={pid}"))
    {
        return Ok(LaunchOutcome::StarwardFailed);
    }
    Ok(LaunchOutcome::Started)
}

/// The main window, which elevation prompts belong to.
fn owner(app: &AppHandle) -> Option<isize> {
    let window = app.get_webview_window("main")?;
    window.hwnd().ok().map(|hwnd| hwnd.0 as isize)
}

#[tauri::command]
pub async fn launch_game(app: AppHandle, client: Client) -> Result<LaunchOutcome, Error> {
    tauri::async_runtime::spawn_blocking(move || {
        let launcher = app.state::<Launcher>();
        let _guard = launcher.launching.try_lock().map_err(|_| Error::Running)?;
        let prefs = launcher.prefs()?;
        let path = prefs.path(client).ok_or(Error::InvalidGame)?;
        client.validate(path)?;
        launch_checked(
            client,
            prefs.starward,
            || {
                win::capture::find_processes(&GAME_PROCESSES, &mut Vec::new())
                    .map(|ps| !ps.is_empty())
            },
            || start::launch(client, path, owner(&app)),
            win::starward::available,
            win::starward::send_playtime,
        )
    })
    .await
    .map_err(|err| Error::Failed(err.to_string()))?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn game(client: Client, pid: u32) -> Running {
        Running {
            name: client.exe().into(),
            pid,
            started_ms: Some(100),
        }
    }

    fn decline(candidate: &Path, silent: bool) -> Action {
        Action::Answer {
            candidate: candidate.into(),
            save: false,
            silent,
        }
    }

    #[test]
    fn playtime_uses_the_launched_client_and_pid_once() {
        for (client, expected) in [
            (Client::Cn, "starward://playtime/hk4e_cn?pid=1122"),
            (Client::Global, "starward://playtime/hk4e_global?pid=1122"),
        ] {
            for pref in [None, Some(true)] {
                let mut calls = Vec::new();
                let result = launch_checked(
                    client,
                    pref,
                    || Some(false),
                    || Ok(1122),
                    || true,
                    |uri| {
                        calls.push(uri.to_owned());
                        true
                    },
                );
                assert_eq!(result.unwrap(), LaunchOutcome::Started);
                assert_eq!(calls, [expected]);
            }
        }
    }

    #[test]
    fn last_scan_and_cancelled_launch_never_dispatch_playtime() {
        for running in [Some(true), None] {
            let result = launch_checked(
                Client::Cn,
                None,
                || running,
                || panic!("must not launch"),
                || panic!("must not query"),
                |_| panic!("must not send"),
            );
            assert!(matches!(
                (running, result),
                (Some(true), Err(Error::Running)) | (None, Err(Error::ScanFailed))
            ));
        }
        let cancelled = launch_checked(
            Client::Cn,
            None,
            || Some(false),
            || Err(ElevateError::Declined),
            || panic!("must not query"),
            |_| panic!("must not send"),
        );
        assert!(matches!(cancelled, Err(Error::Cancelled)));
    }

    #[test]
    fn playtime_is_optional_and_never_turns_a_launch_into_an_error() {
        for (pref, available) in [(None, false), (Some(true), false), (Some(false), true)] {
            assert_eq!(
                launch_checked(
                    Client::Cn,
                    pref,
                    || Some(false),
                    || Ok(42),
                    || available,
                    |_| panic!("disabled")
                )
                .unwrap(),
                LaunchOutcome::Started
            );
        }
        for pid in [0, u32::MAX] {
            assert_eq!(
                launch_checked(
                    Client::Global,
                    None,
                    || Some(false),
                    || Ok(pid),
                    || true,
                    |_| panic!("invalid PID")
                )
                .unwrap(),
                LaunchOutcome::StarwardFailed
            );
        }
        let warning = launch_checked(
            Client::Cn,
            None,
            || Some(false),
            || Ok(42),
            || true,
            |_| false,
        )
        .unwrap();
        assert_eq!(serde_json::to_value(warning).unwrap(), "starwardFailed");
    }

    #[test]
    fn starward_choice_survives_old_settings_path_edits_and_restarts() {
        let dir = tempfile::tempdir().unwrap();
        let storage = Storage::open(dir.path().into());
        storage
            .set_setting(
                KEY,
                r#"{"cn":{"path":null,"silent":true},"global":{"path":null,"silent":false}}"#,
            )
            .unwrap();
        let launcher = Launcher::new(&storage);
        assert_eq!(launcher.lock().as_ref().unwrap().prefs.starward, None);
        for choice in [false, true] {
            launcher.set_starward(&storage, choice).unwrap();
            launcher
                .configure(
                    &storage,
                    Client::Global,
                    Action::SetSilent { silent: !choice },
                    None,
                )
                .unwrap();
            let restored = Launcher::new(&storage).lock().clone().unwrap();
            assert_eq!(restored.prefs.starward, Some(choice));
            assert!(restored.prefs.cn.silent);
            for available in [false, true] {
                let view = LauncherView {
                    status: restored.clone(),
                    starward_available: available,
                };
                let json = serde_json::to_value(view).unwrap();
                assert_eq!(json["starwardAvailable"], available);
                assert_eq!(json["prefs"]["starward"], choice);
            }
        }
    }

    #[test]
    fn runtime_follows_the_oldest_live_game_even_without_path_access() {
        let mut status = Status::default();
        let mut games = [game(Client::Cn, 10), game(Client::Global, 20)];
        games[0].started_ms = Some(700);
        assert!(status.observe(Some(&games), |_| None));
        assert_eq!(status.started_at, Some(100));
        assert!(!status.observe(Some(&games), |_| None));
        assert!(status.observe(Some(&games[..1]), |_| None));
        assert_eq!(status.started_at, Some(700));
        assert_eq!(serde_json::to_value(&status).unwrap()["startedAt"], 700);
        games[0].started_ms = None;
        assert!(status.observe(Some(&games[..1]), |_| None));
        assert_eq!(status.running, Some(true));
        assert_eq!(status.started_at, None);
        assert!(status.observe(Some(&[]), |_| None));
        assert_eq!(status.running, Some(false));
        assert_eq!(status.started_at, None);
    }

    #[test]
    fn changes_are_isolated_and_rejections_are_not_saved_as_paths() {
        let mut status = Status::default();
        let mut games = [game(Client::Cn, 10), game(Client::Global, 20)];
        let cn = PathBuf::from(r"D:\Games\YuanShen.exe");
        let global = PathBuf::from(r"D:\Games\GenshinImpact.exe");
        let query = |pid| {
            Some(if pid == 10 {
                cn.clone()
            } else {
                global.clone()
            })
        };
        assert!(status.observe(Some(&games), query));
        assert_eq!(status.cn.candidate.as_ref(), Some(&cn));
        assert_eq!(status.global.candidate.as_ref(), Some(&global));
        status
            .change(Client::Cn, decline(&cn, false), None)
            .unwrap();
        status
            .change(Client::Global, decline(&global, true), None)
            .unwrap();
        assert!(!status.observe(Some(&games), |_| panic!("repeated query")));
        assert!(status.cn.candidate.is_none());
        assert!(status.global.candidate.is_none());
        let stored = serde_json::to_string(&status.prefs).unwrap();
        assert!(!stored.contains("Games"));
        let restored: Preferences = serde_json::from_str(&stored).unwrap();
        assert!(!restored.cn.silent && restored.global.silent);
        let mut reopened = Status {
            prefs: restored,
            ..Status::default()
        };
        reopened.observe(Some(&games), |_| panic!("already declined this run"));
        assert_eq!(reopened.running, Some(true));
        status.observe(None, query);
        assert_eq!(status.running, None);
        status.observe(Some(&games), query);
        assert!(status.cn.candidate.is_none());
        status.observe(Some(&[]), query);
        assert_eq!(status.running, Some(false));
        games[0].started_ms = Some(101);
        status.observe(Some(&games), query);
        assert_eq!(status.cn.candidate.as_ref(), Some(&cn));
        assert!(status.global.candidate.is_none());
        status
            .change(Client::Global, Action::SetSilent { silent: false }, None)
            .unwrap();
        status.observe(Some(&games), query);
        assert_eq!(status.global.candidate, Some(global));
    }

    #[test]
    fn unknown_path_still_counts_as_running_and_a_new_process_can_move() {
        let mut status = Status::default();
        let mut games = [game(Client::Cn, 10)];
        let old = PathBuf::from(r"C:\Game\YuanShen.exe");
        let new = PathBuf::from(r"D:\Game\YuanShen.exe");
        status.prefs.cn.path = Some(old.clone());
        status.observe(Some(&games), |_| None);
        assert_eq!(status.running, Some(true));
        status.observe(Some(&games), |_| Some(r"c:\game\YUANSHEN.EXE".into()));
        assert!(status.cn.candidate.is_none());
        games[0].started_ms = Some(200);
        status.observe(Some(&games), |_| Some(new.clone()));
        status.observe(Some(&[]), |_| None);
        assert_eq!(status.cn.candidate.as_ref(), Some(&new));
        assert!(matches!(
            status.change(Client::Cn, decline(&old, false), None),
            Err(Error::Changed)
        ));
        status
            .change(Client::Cn, decline(&new, false), None)
            .unwrap();
        assert_eq!(status.prefs.cn.path, Some(old));
    }

    #[test]
    fn failed_event_is_retried_even_without_a_new_process_change() {
        let dir = tempfile::tempdir().unwrap();
        let launcher = Launcher::new(&Storage::open(dir.path().into()));
        launcher.notify(true, || {
            Err(tauri::Error::Io(std::io::Error::other("offline")))
        });
        let mut retried = false;
        launcher.notify(false, || {
            retried = true;
            Ok(())
        });
        assert!(retried);
        launcher.notify(false, || panic!("already delivered"));
    }

    #[test]
    fn corrupt_settings_require_explicit_reset_and_retries_preserve_repairs() {
        let dir = tempfile::tempdir().unwrap();
        let storage = Storage::open(dir.path().into());
        storage.set_setting(KEY, "{").unwrap();
        let launcher = Launcher::new(&storage);
        assert!(matches!(
            launcher.snapshot(&storage, false),
            Err(Error::Corrupt)
        ));
        assert_eq!(storage.read_setting(KEY).unwrap().as_deref(), Some("{"));
        let pending_reset = Launcher::new(&storage);
        let repaired = Preferences {
            starward: Some(false),
            ..Preferences::default()
        };
        repaired.save(&storage).unwrap();
        assert_eq!(
            launcher.snapshot(&storage, false).unwrap().prefs.starward,
            Some(false)
        );
        assert_eq!(
            pending_reset
                .snapshot(&storage, true)
                .unwrap()
                .prefs
                .starward,
            Some(false)
        );
        storage.set_setting(KEY, "invalid").unwrap();
        let broken = Launcher::new(&storage);
        assert!(broken.snapshot(&storage, true).is_ok());
        assert!(Preferences::load(&storage).unwrap() == Preferences::default());
    }

    #[test]
    fn declined_paths_survive_reopening_the_database_without_storing_paths() {
        let dir = tempfile::tempdir().unwrap();
        let mut games = [game(Client::Cn, 10), game(Client::Global, 20)];
        let cn = PathBuf::from(r"D:\Games\YuanShen.exe");
        let global = PathBuf::from(r"D:\Games\GenshinImpact.exe");
        {
            let storage = Storage::open(dir.path().into());
            let launcher = Launcher::new(&storage);
            launcher
                .lock()
                .as_mut()
                .unwrap()
                .observe(Some(&games), |pid| {
                    Some(if pid == 10 {
                        cn.clone()
                    } else {
                        global.clone()
                    })
                });
            launcher
                .configure(&storage, Client::Cn, decline(&cn, false), None)
                .unwrap();
            launcher
                .configure(&storage, Client::Global, decline(&global, true), None)
                .unwrap();
        }
        let storage = Storage::open(dir.path().into());
        assert!(
            !storage
                .read_setting(KEY)
                .unwrap()
                .unwrap()
                .contains("Games")
        );
        let mut status = Launcher::new(&storage).snapshot(&storage, false).unwrap();
        assert!(status.prefs.global.silent);
        assert_eq!(status.prefs.cn.skipped_run, Some((10, 100)));
        status.observe(Some(&games), |_| panic!("already declined this session"));
        games[0].started_ms = Some(101);
        games[1].started_ms = Some(101);
        status.observe(Some(&games), |pid| {
            assert_eq!(pid, 10);
            Some(cn.clone())
        });
        assert_eq!(status.cn.candidate, Some(cn));
        assert!(status.global.candidate.is_none());
    }

    #[test]
    fn only_confirmed_settings_survive_a_restart() {
        let dir = tempfile::tempdir().unwrap();
        let storage = Storage::open(dir.path().into());
        let path = dir.path().join("YuanShen.exe");
        let mut prefs = Preferences::default();
        prefs.cn.path = Some(path.clone());
        prefs.save(&storage).unwrap();
        let launcher = Launcher::new(&storage);
        launcher
            .configure(
                &storage,
                Client::Global,
                Action::SetSilent { silent: true },
                None,
            )
            .unwrap();
        let restored = Launcher::new(&storage);
        let snapshot = restored.lock().clone().unwrap();
        assert_eq!(snapshot.prefs.cn.path, Some(path));
        assert!(snapshot.prefs.global.silent);
        assert!(snapshot.prefs.global.path.is_none());
        assert_eq!(snapshot.running, None);
        launcher
            .configure(&storage, Client::Cn, Action::Clear, None)
            .unwrap();
        assert!(
            Launcher::new(&storage)
                .lock()
                .as_ref()
                .unwrap()
                .prefs
                .cn
                .path
                .is_none()
        );
    }

    #[test]
    fn native_selection_and_confirmation_validate_the_correct_file_before_replacing() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("YuanShen.exe");
        let mut status = Status::default();
        assert!(!Client::Cn.matches(Path::new("YuanShen.exe")));
        assert!(!Client::Cn.matches(Path::new(r"C:\GenshinImpact.exe")));
        assert!(!Client::Cn.matches(Path::new(r"C:\YuanShen.exe.lnk")));
        assert!(Client::Cn.validate(&path).is_err());
        std::fs::write(&path, b"invalid").unwrap();
        assert!(Client::Cn.validate(&path).is_err());
        // A trusted Windows PE fixture for file checks only. No process is launched.
        std::fs::copy(win::capture::system_dir().unwrap().join("where.exe"), &path).unwrap();
        let data = dir.path().join("YuanShen_Data");
        std::fs::create_dir(&data).unwrap();
        std::fs::write(data.join("globalgamemanagers"), []).unwrap();
        assert!(win::capture::is_game_binary(&path));
        assert!(Client::Cn.validate(&path).is_err());
        assert!(
            status
                .change(Client::Global, Action::Pick, Some(path.clone()))
                .is_err()
        );
        status.observe(Some(&[game(Client::Cn, 1)]), |_| Some(path.clone()));
        let answer = Action::Answer {
            candidate: path.clone(),
            save: true,
            silent: false,
        };
        assert!(matches!(
            status.change(Client::Cn, answer, None),
            Err(Error::InvalidGame)
        ));
        assert!(status.prefs.cn.path.is_none());
        assert!(status.cn.candidate.is_some());
        assert!(
            status
                .change(Client::Cn, Action::Pick, Some(dir.path().join("wrong.exe")))
                .is_err()
        );
        assert!(status.change(Client::Cn, Action::Pick, Some(path)).is_err());
        assert!(status.prefs.cn.path.is_none());
    }

    #[test]
    #[ignore = "set MOONGAZER_TEST_GAME to an installed game executable; never launches it"]
    fn installed_game_passes_selection_and_confirmation() {
        let path = PathBuf::from(std::env::var_os("MOONGAZER_TEST_GAME").unwrap());
        let client = if Client::Cn.matches(&path) {
            Client::Cn
        } else {
            Client::Global
        };
        let mut status = Status::default();
        status
            .change(client, Action::Pick, Some(path.clone()))
            .unwrap();
        status.change(client, Action::Clear, None).unwrap();
        status.observe(Some(&[game(client, 1)]), |_| Some(path.clone()));
        status
            .change(
                client,
                Action::Answer {
                    candidate: path.clone(),
                    save: true,
                    silent: false,
                },
                None,
            )
            .unwrap();
        let prefs = match client {
            Client::Cn => status.prefs.cn,
            Client::Global => status.prefs.global,
        };
        assert_eq!(prefs.path, Some(path));
    }
}
