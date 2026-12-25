// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Update checks. A new version is downloaded in the background and put in
//! place when the user restarts: by the NSIS installer for the installed
//! build, by swapping the executable for the portable one. A portable build
//! in a read-only folder only opens the download page.
//!
//! A build whose `plugins.updater.endpoints` is empty has updates off.

use std::ffi::OsString;
use std::process::Command;
use std::sync::{Mutex, MutexGuard, mpsc};

use anyhow::Context;
use serde::Serialize;
use tauri::{AppHandle, Emitter, State};
use tauri_plugin_updater::{Update, UpdaterExt};

use crate::portable;
use crate::update_route::{self, Route};

/// The portable zip's entry in `latest.json`.
const PORTABLE_TARGET: &str = "windows-x86_64-portable";
const PROGRESS_EVENT: &str = "update-progress";

/// The update found by the last check and, once downloaded, its package:
/// the installer, or the portable zip.
#[derive(Default)]
pub struct Pending {
    update: Mutex<Option<Update>>,
    package: Mutex<Option<Vec<u8>>>,
}

/// A poisoned lock still holds a usable value: nothing here is left half done.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|e| e.into_inner())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    version: String,
    portable: bool,
    updates_enabled: bool,
    /// Whether an update is downloaded and put in place on restart, rather
    /// than only pointing to the download page.
    updates_in_place: bool,
    /// Whether this is a test build: one made with its own identifier, so
    /// its data stays apart from the release's.
    test_build: bool,
}

/// The release's identifier, as in tauri.conf.json.
const RELEASE_IDENTIFIER: &str = "io.github.capybara-sea.moongazer";

/// Another identifier than the release's makes a test build, except the dev
/// branch's (".dev"), which has its own badge.
pub fn is_test_build(identifier: &str) -> bool {
    identifier != RELEASE_IDENTIFIER && !identifier.ends_with(".dev")
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    version: String,
    notes: Option<String>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Progress {
    downloaded: u64,
    total: Option<u64>,
}

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "camelCase")]
pub enum UpdateError {
    Check(String),
    Download(String),
    Install(String),
    NothingPending,
}

#[tauri::command]
pub fn app_info(app: AppHandle, mode: State<'_, portable::Mode>) -> AppInfo {
    AppInfo {
        version: app.package_info().version.to_string(),
        portable: mode.portable,
        // Linux builds are compiled locally and have no release packages to install.
        updates_enabled: cfg!(windows) && updates_enabled(&app),
        updates_in_place: !mode.portable || mode.replaceable,
        test_build: is_test_build(&app.config().identifier),
    }
}

/// `plugins.updater.endpoints` in tauri.conf.json.
fn configured_endpoints(app: &AppHandle) -> Vec<String> {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|config| config.get("endpoints"))
        .and_then(|endpoints| endpoints.as_array())
        .map(|endpoints| {
            endpoints
                .iter()
                .filter_map(|url| url.as_str().map(str::to_owned))
                .collect()
        })
        .unwrap_or_default()
}

fn updates_enabled(app: &AppHandle) -> bool {
    !configured_endpoints(app).is_empty()
}

/// Checks the sources `route` names. The update downloads from where its
/// latest.json came from. `quick` puts a time limit on a lone source too:
/// the check just before installing must not hold the restart up.
#[tauri::command]
pub async fn check_update(
    app: AppHandle,
    mode: State<'_, portable::Mode>,
    pending: State<'_, Pending>,
    route: Route,
    quick: bool,
) -> Result<Option<UpdateInfo>, UpdateError> {
    let endpoints = update_route::endpoints(&configured_endpoints(&app), route);
    let found = match endpoints.as_slice() {
        [] => return Err(UpdateError::Check("no update source".to_owned())),
        // One alone has no time limit unless asked: there is nothing to give way to.
        [endpoint] => check_source(&app, mode.portable, endpoint.clone(), quick)
            .await
            .map_err(|err| UpdateError::Check(err.to_string()))?,
        _ => check_all(&app, mode.portable, endpoints).await?,
    };
    Ok(keep_found(&pending, found))
}

/// Checks every source at once and passes over those that fail. The newest
/// version found wins, so a mirror a release behind cannot hide it; when more
/// than one source has it, the update comes from the one that downloads
/// fastest.
async fn check_all(
    app: &AppHandle,
    portable: bool,
    endpoints: Vec<tauri::Url>,
) -> Result<Option<Update>, UpdateError> {
    let checks: Vec<_> = endpoints
        .into_iter()
        .map(|endpoint| {
            let app = app.clone();
            tauri::async_runtime::spawn(async move {
                let source = update_route::source_of(&endpoint);
                (source, check_source(&app, portable, endpoint, true).await)
            })
        })
        .collect();
    let mut found = Vec::new();
    let mut current = false;
    let mut failed = None;
    for check in checks {
        match check.await {
            Ok((_, Ok(Some(update)))) => found.push(update),
            Ok((_, Ok(None))) => current = true,
            Ok((source, Err(err))) => {
                tracing::warn!(?source, error = %err, "update source failed");
                failed = Some(err.to_string());
            }
            Err(err) => failed = Some(err.to_string()),
        }
    }
    let newest = found
        .iter()
        .map(|u| update_route::version_key(&u.version))
        .max();
    found.retain(|u| Some(update_route::version_key(&u.version)) == newest);
    if found.len() > 1 {
        let urls = found.iter().map(|u| u.download_url.clone()).collect();
        let speeds = update_route::speeds(urls).await;
        let sources: Vec<_> = found
            .iter()
            .map(|u| update_route::source_of(&u.download_url))
            .collect();
        tracing::info!(?sources, ?speeds, "update downloads sampled");
        if let Some(index) = update_route::fastest(&speeds) {
            found.swap(0, index);
        }
    }
    match found.into_iter().next() {
        Some(update) => Ok(Some(update)),
        None if current => Ok(None),
        None => Err(UpdateError::Check(
            failed.unwrap_or_else(|| "no update source".to_owned()),
        )),
    }
}

async fn check_source(
    app: &AppHandle,
    portable: bool,
    endpoint: tauri::Url,
    limited: bool,
) -> tauri_plugin_updater::Result<Option<Update>> {
    let mut builder = app.updater_builder().endpoints(vec![endpoint])?;
    // Only the check: the updater gives the update it finds no time limit
    // for the download.
    if limited {
        builder = builder.timeout(update_route::CHECK_TIMEOUT);
    }
    if portable {
        builder = builder.target(PORTABLE_TARGET);
    }
    builder.build()?.check().await
}

/// Keeps what a check found for the download. A package already downloaded
/// stays when the check finds its version again, or nothing; it goes for
/// another version.
fn keep_found(pending: &Pending, update: Option<Update>) -> Option<UpdateInfo> {
    let info = update.as_ref().map(|u| UpdateInfo {
        version: u.version.clone(),
        notes: u.body.clone(),
    });
    let source = update
        .as_ref()
        .map(|u| update_route::source_of(&u.download_url));
    let mut kept = lock(&pending.update);
    let stays = keeps_package(
        kept.as_ref().map(|u| u.version.as_str()),
        update.as_ref().map(|u| u.version.as_str()),
    );
    if !stays {
        *kept = update;
        *lock(&pending.package) = None;
    }
    tracing::info!(
        available = info.is_some(),
        ?source,
        stays,
        "update check finished"
    );
    info
}

fn keeps_package(kept: Option<&str>, found: Option<&str>) -> bool {
    found.is_none() || kept == found
}

/// `page` is our own field in latest.json; without it, the zip itself.
fn download_page(update: &Update) -> String {
    update
        .raw_json
        .get("page")
        .and_then(|page| page.as_str())
        .map_or_else(|| update.download_url.to_string(), str::to_owned)
}

/// Downloads the pending update's package and keeps it in memory. The updater
/// checks its signature before returning it.
#[tauri::command]
pub async fn download_update(
    app: AppHandle,
    pending: State<'_, Pending>,
) -> Result<(), UpdateError> {
    let update = lock(&pending.update)
        .clone()
        .ok_or(UpdateError::NothingPending)?;
    tracing::info!(version = %update.version, "downloading update");
    let mut downloaded = 0u64;
    let package = update
        .download(
            move |chunk, total| {
                downloaded += chunk as u64;
                // Progress is cosmetic; a dropped event only freezes the bar.
                let _ = app.emit(PROGRESS_EVENT, Progress { downloaded, total });
            },
            || {},
        )
        .await
        .map_err(|err| UpdateError::Download(err.to_string()))?;
    *lock(&pending.package) = Some(package);
    tracing::info!("update downloaded");
    Ok(())
}

/// Installed build: runs the downloaded installer, which closes the app and
/// opens it again when done. Portable build: swaps in the new executable and
/// restarts, or, in a read-only folder, opens the download page.
#[tauri::command]
pub async fn install_update(
    app: AppHandle,
    mode: State<'_, portable::Mode>,
    pending: State<'_, Pending>,
) -> Result<(), UpdateError> {
    if mode.portable && !mode.replaceable {
        // Opening the page keeps the update pending, so the button works again.
        let page = {
            let guard = lock(&pending.update);
            let update = guard.as_ref().ok_or(UpdateError::NothingPending)?;
            download_page(update)
        };
        // latest.json itself is not signed, so it gets no say over the scheme.
        if !page.starts_with("https://") {
            return Err(UpdateError::Install(format!(
                "the download page is not https: {page}"
            )));
        }
        tracing::info!("opening the download page");
        return crate::shell::open_url(page).map_err(UpdateError::Install);
    }

    // The capture mode runs this same exe, which the update replaces; it has
    // to be gone first. Checked before the package is taken, so a failure
    // keeps it for another try.
    let sync = tauri::Manager::try_state::<crate::capture::service::AutoSync>(&app);
    let sync_was_on = sync
        .as_ref()
        .is_some_and(|sync| sync.status().phase != crate::capture::service::Phase::Off);
    if let Some(sync) = &sync
        && !sync.shutdown()
    {
        if sync_was_on {
            sync.update_failed();
        }
        return Err(UpdateError::Install(
            "auto sync's capture mode did not exit".to_owned(),
        ));
    }
    let package = lock(&pending.package)
        .take()
        .ok_or(UpdateError::NothingPending)?;
    let update = lock(&pending.update)
        .clone()
        .ok_or(UpdateError::NothingPending)?;
    tracing::info!(version = %update.version, "installing update");
    let installed = if mode.portable {
        install_portable(&app, &package)
    } else {
        // On success this exits the app; the installer starts it again.
        update
            .install(&package)
            .map_err(|err| UpdateError::Install(err.to_string()))
    };
    if installed.is_err() {
        // Kept, so the user can try again without downloading it again.
        *lock(&pending.package) = Some(package);
        if sync_was_on && let Some(sync) = &sync {
            sync.update_failed();
        }
    }
    installed
}

/// Swaps in the new executable and starts it; this one then exits.
fn install_portable(app: &AppHandle, package: &[u8]) -> Result<(), UpdateError> {
    let failed = |err: anyhow::Error| UpdateError::Install(format!("{err:#}"));
    let exe = portable::app_exe()
        .context("finding the program")
        .map_err(failed)?;
    portable::replace_exe(&exe, package).map_err(failed)?;
    #[cfg(windows)]
    crate::elevation::refresh_grant(app, &exe);
    // The new program is in place, so this one exits even if starting it
    // fails; it then starts the next time the user opens the app, and staying
    // open would only offer an update that can no longer be applied.
    if let Err(err) = relaunch(app, &[]) {
        tracing::error!(error = %err, "starting the new version failed");
        app.exit(0);
    }
    Ok(())
}

/// Tauri's updater reuses its managed startup arguments when it relaunches
/// the app. An app the user restarts shows its window even if Windows
/// started it.
pub fn restart_env(mut env: tauri::Env) -> tauri::Env {
    if crate::startup::launched(&env.args_os) {
        env.args_os.truncate(1);
    }
    env
}

/// Starts the program again with `args` and exits this one; stays when the
/// new one cannot be started.
pub fn relaunch(app: &AppHandle, args: &[OsString]) -> std::io::Result<()> {
    let exe = portable::app_exe()?;
    release_instance(app);
    // Elevated, a child would be too, from an exe the user can replace: the
    // desktop's Explorer starts it as the user, and it asks to elevate again.
    #[cfg(windows)]
    if crate::win::grant::elevated() {
        let parameters: Vec<String> = args
            .iter()
            .map(|arg| format!("\"{}\"", arg.to_string_lossy()))
            .collect();
        crate::win::shell::execute(&exe.to_string_lossy(), &parameters.join(" "))
            .map_err(std::io::Error::other)?;
        app.exit(0);
        return Ok(());
    }
    let _new = Command::new(&exe).args(args).spawn()?;
    // The user clicked in this one. Its window closes about when the new one
    // opens, which then may not come to the front by itself.
    #[cfg(windows)]
    crate::win::capture::allow_foreground(_new.id());
    app.exit(0);
    Ok(())
}

/// Releases the single-instance lock, before this app starts the one that
/// replaces it.
pub fn release_instance(app: &AppHandle) {
    // Released first, or the new program finds this one's single-instance
    // lock, hands over its arguments and exits. The lock is a mutex and a
    // window that only the main thread, which made them, can release, and
    // commands run elsewhere.
    let (released, wait) = mpsc::channel();
    let handle = app.clone();
    let queued = app.run_on_main_thread(move || {
        tauri_plugin_single_instance::destroy(&handle);
        let _ = released.send(());
    });
    if queued.is_err() || wait.recv().is_err() {
        tracing::warn!("the single-instance lock was not released");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_package_goes_only_for_another_version() {
        assert!(keeps_package(Some("0.4.8"), Some("0.4.8")));
        assert!(keeps_package(Some("0.4.8"), None));
        assert!(!keeps_package(Some("0.4.7"), Some("0.4.8")));
        assert!(!keeps_package(None, Some("0.4.8")));
    }

    #[test]
    fn only_another_identifier_than_the_releases_makes_a_test_build() {
        assert!(!is_test_build("io.github.capybara-sea.moongazer"));
        assert!(is_test_build("io.github.capybara-sea.moongazer.v02test"));
        assert!(!is_test_build("io.github.capybara-sea.moongazer.dev"));
    }

    #[test]
    fn an_updater_restart_shows_the_window() {
        let mut env = tauri::Env::default();
        env.args_os = ["App.exe", "--autostart"].map(Into::into).to_vec();
        assert_eq!(restart_env(env).args_os, [std::ffi::OsStr::new("App.exe")]);
    }
}
