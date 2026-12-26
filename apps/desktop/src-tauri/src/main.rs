// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Moongazer desktop app: window, commands and app-level services.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(all(unix, not(target_os = "linux")))]
compile_error!("Moongazer's Unix support is Linux-only; macOS is not supported yet");

mod background;
mod capture;
mod data_location;
#[cfg(windows)]
mod elevation;
mod friendship;
mod gear;
mod icons;
#[cfg(windows)]
mod ingame;
#[cfg(windows)]
mod launcher;
mod logging;
mod materials;
mod notices;
mod planner;
mod portable;
mod public_data;
mod reminders;
mod shell;
mod snapshots;
#[cfg(windows)]
mod startup;
#[cfg(target_os = "linux")]
#[path = "startup_linux.rs"]
mod startup;
mod tasks;
mod text;
mod teyvat_map;
mod update;
mod update_route;
mod user_agent;
#[cfg(windows)]
mod webview2;
#[cfg(windows)]
#[expect(
    unsafe_code,
    reason = "the app's one Windows FFI module: dialogs, and auto sync's elevation and pipes"
)]
mod win;
#[cfg(target_os = "linux")]
#[expect(
    unsafe_code,
    reason = "the app's Unix FFI module: process scanning and peer credentials"
)]
#[path = "win_unix.rs"]
mod win;
mod wishes;

use anyhow::Context;
use tauri::window::Color;
use tauri::{Manager, Theme};
use tauri_plugin_decorum::WebviewWindowExt;

/// `--background` of the dark theme in index.css.
const DARK_BACKGROUND: Color = Color(0x14, 0x1c, 0x30, 0xff);

fn main() {
    // The capture mode and the elevated jobs are this exe too, and branch
    // off before anything of the app's own runs.
    if let Some(code) = capture::helper::run_if_asked() {
        std::process::exit(code);
    }
    #[cfg(windows)]
    if let Some(code) = elevation::run_if_asked() {
        std::process::exit(code);
    }
    text::init();

    // Any panic ends the app with a dialog. Most startup failures (the window,
    // the webview, the log directory) are panics inside Tauri, and a panic in
    // a background thread would otherwise leave a half-working app behind.
    // Only decoding may fail alone: auto sync then shows it as interrupted.
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        default_hook(info);
        if std::thread::current().name() == Some(capture::DECODER_THREAD) {
            tracing::error!(
                message = info.payload_as_str().unwrap_or(""),
                "decoding panicked"
            );
            return;
        }
        tracing::error!(%info, "panicked");
        // The location is a path on the build machine; it goes to the log only.
        fatal(info.payload_as_str().unwrap_or("unknown error"));
    }));

    let mut context = tauri::generate_context!();
    #[cfg(windows)]
    if let Some(code) = elevation::hand_off(&context.config().identifier) {
        std::process::exit(code);
    }
    #[cfg(windows)]
    if !webview2::check() {
        return;
    }
    let portable = portable::detect(data_location::in_use(context.config()));
    let data_beside = portable
        .as_ref()
        .filter(|portable| portable.data_beside)
        .map(|portable| portable.exe_dir.as_path());
    if let Some(dir) = data_beside.filter(|dir| !portable::data_writable(dir)) {
        let text = text::text();
        let dir = dir.join(portable::DATA_DIR);
        win::error_box(
            text.app_name,
            &text
                .portable_unwritable
                .replace("{dir}", &dir.to_string_lossy()),
        );
        return;
    }
    if portable.is_some() {
        portable::remove_old_exe();
    }
    let location = match data_beside {
        Some(dir) => {
            portable::apply(&mut context, dir);
            Some(data_location::DataLocation::fixed(
                dir.join(portable::DATA_DIR),
            ))
        }
        None => data_location::resolve(&mut context, portable.is_some()),
    };
    let is_portable = portable.is_some();
    let data_beside = data_beside.is_some();
    let mode = portable::Mode {
        portable: is_portable,
        replaceable: portable.is_some_and(|portable| portable::writable(&portable.exe_dir)),
    };

    let result = tauri::Builder::default()
        // First, so that a second start hands over to the running app before
        // any other plugin sets up.
        .plugin(tauri_plugin_single_instance::init(|app, args, _| {
            if !startup::launched(&args) {
                background::show_main(app);
            }
        }))
        .plugin(tauri_plugin_decorum::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(update::restart_env(tauri::Env::default()))
        .manage(mode)
        .manage(update::Pending::default())
        .manage(icons::Icons::new().unwrap_or_else(|err| fatal(&err.to_string())))
        .register_asynchronous_uri_scheme_protocol(icons::SCHEME, icons::protocol)
        .manage(notices::Notices::new().unwrap_or_else(|err| fatal(&err.to_string())))
        .register_asynchronous_uri_scheme_protocol(notices::SCHEME, notices::protocol)
        .setup(move |app| {
            let guard = logging::init(&app.path().app_log_dir()?)?;
            app.manage(guard);
            let data = app.path().app_local_data_dir()?;
            public_data::start(app.handle(), data.join("cache/public"));
            app.manage(
                location.unwrap_or_else(|| data_location::DataLocation::fixed(data.clone())),
            );
            let storage = snapshots::Storage::open(data);
            let bridge = teyvat_map::BridgeConfig::load(&storage);
            app.manage(storage);
            app.manage(teyvat_map::start_bridge(app.handle().clone(), bridge));
            #[cfg(windows)]
            app.manage(ingame::Running::default());
            #[cfg(windows)]
            app.manage(launcher::Launcher::new(&app.state::<snapshots::Storage>()));
            let window = app
                .get_webview_window("main")
                .context("the main window is missing")?;
            // Frameless window with title bar buttons drawn in the page (see
            // AppShell). Hovering maximize opens Snap Layouts by simulating
            // Win+Z, which the user accepted knowingly.
            window.create_overlay_titlebar()?;
            // The window starts hidden (tauri.conf.json), so with a dark
            // system theme it never shows WebView2's white default.
            if window.theme()? == Theme::Dark {
                window.set_background_color(Some(DARK_BACKGROUND))?;
            }
            // Started by Windows it stays in the tray, if set so.
            let in_tray = startup::launched(std::env::args_os());
            if in_tray {
                background::set_page_shown(app.handle(), false);
            } else {
                window.show()?;
            }
            #[cfg(windows)]
            elevation::accept_starts(app.handle());
            #[cfg(windows)]
            elevation::clear_earlier_grants(app.handle());
            #[cfg(windows)]
            forget_passport_sign_in(&app.config().identifier);
            background::tray(app.handle())?;
            background::on_notification_click(app.handle())?;
            #[cfg(windows)]
            let owner = window.hwnd().ok().map(|hwnd| hwnd.0 as isize);
            #[cfg(target_os = "linux")]
            let owner = None;
            app.manage(capture::service::AutoSync::spawn(
                app.handle(),
                owner,
                !in_tray,
            ));
            tracing::info!(
                version = %app.package_info().version,
                portable = is_portable,
                data_beside,
                "started"
            );
            Ok(())
        })
        .on_window_event(background::on_window_event)
        .invoke_handler(tauri::generate_handler![
            background::notify,
            #[cfg(windows)]
            launcher::launcher_status,
            #[cfg(windows)]
            launcher::reset_corrupt_launcher,
            #[cfg(windows)]
            launcher::configure_game,
            #[cfg(windows)]
            launcher::set_starward,
            #[cfg(windows)]
            launcher::launch_game,
            #[cfg(windows)]
            elevation::elevation_status,
            #[cfg(windows)]
            elevation::set_elevation_grant,
            #[cfg(windows)]
            elevation::restart_elevated,
            #[cfg(windows)]
            elevation::take_resume_page,
            #[cfg(windows)]
            ingame::ingame_lock,
            #[cfg(windows)]
            ingame::ingame_equip,
            #[cfg(windows)]
            ingame::ingame_cancel,
            background::set_language,
            background::set_close_quits,
            startup::start_with_windows,
            startup::set_start_with_windows,
            snapshots::import_snapshot,
            snapshots::keep_snapshot,
            snapshots::delete_snapshot,
            snapshots::delete_account,
            snapshots::list_snapshots,
            snapshots::snapshot_export,
            snapshots::export_good_file,
            snapshots::session_timeline,
            data_location::data_dir,
            data_location::plan_data_dir,
            data_location::move_data_dir,
            snapshots::open_data_dir,
            snapshots::open_log_dir,
            snapshots::open_homepage,
            snapshots::open_group_chat,
            snapshots::open_channel,
            snapshots::open_guide_search,
            snapshots::open_spincrystal_map,
            public_data::public_index,
            public_data::open_character_guide,
            snapshots::open_travelers_tales,
            teyvat_map::open_teyvat_map,
            teyvat_map::set_teyvat_map_always_on_top,
            teyvat_map::get_teyvat_map_bridge,
            teyvat_map::set_teyvat_map_bridge,
            teyvat_map::export_teyvat_map_script,
            teyvat_map::open_teyvat_map_page,
            teyvat_map::install_teyvat_map_script,
            snapshots::open_arcana_exchange,
            planner::planner_data,
            planner::save_planner_data,
            planner::read_plan_file,
            planner::export_plan_file,
            gear::gear_data,
            gear::save_gear_data,
            tasks::tasks_data,
            tasks::save_tasks_data,
            reminders::reminders_data,
            reminders::save_reminders_data,
            materials::pinned_materials,
            materials::save_pinned_materials,
            materials::material_history,
            friendship::friendship_history,
            wishes::wish_records,
            wishes::waiting_wishes,
            wishes::wish_uids,
            wishes::mark_radiance,
            wishes::refile_wishes,
            wishes::delete_wish_archive,
            wishes::read_wish_file,
            wishes::import_wish_file,
            wishes::export_wish_file,
            wishes::save_share_image,
            wishes::reveal_file,
            wishes::open_uigf,
            wishes::refresh_wishes,
            wishes::cancel_wish_read,
            wishes::read_wish_link,
            wishes::wish_link,
            icons::prefetch_icons,
            icons::stop_icon_prefetch,
            notices::cached_notices,
            notices::fetch_notices,
            update::app_info,
            update::check_update,
            update_route::probe_update_sources,
            update::download_update,
            update::install_update,
            capture::service::capture_status,
            capture::service::capture_changes,
            capture::service::capture_start,
            capture::service::capture_stop,
            capture::service::capture_save_now,
            capture::settings::sync_settings,
            capture::settings::set_sync_auto_start,
            capture::settings::set_wish_auto_read,
            capture::settings::set_capture_method,
            capture::npcap::install_npcap,
            capture::npcap::open_npcap_page,
            capture::npcap::check_npcap,
        ])
        .build(context);

    match result {
        // The event loop never returns on Windows.
        Ok(app) => app.run(|app, event| {
            if let tauri::RunEvent::Exit = event {
                on_exit(app);
            }
        }),
        Err(err) => fatal(&err.to_string()),
    }
}

/// The app is exiting (not on a fatal error or an installer update, which
/// exit at once; the capture mode then sees its pipe close and exits too).
fn on_exit(app: &tauri::AppHandle) {
    if let Some(sync) = app.try_state::<capture::service::AutoSync>() {
        sync.shutdown();
    }
}

/// Versions 0.6.3 to 0.8.3 could keep a cloud sign-in in Credential Manager,
/// under the app's identifier. Nothing reads it, so every start removes it;
/// none there is no error.
#[cfg(windows)]
fn forget_passport_sign_in(identifier: &str) {
    let target = format!("{identifier}/HutaoDesktopOAuth/v1");
    if let Err(error) = win::credentials::remove(&target) {
        tracing::warn!(%error, "removing the earlier sign-in failed");
    }
}

/// Shows the error and exits. The release build has no console, so the
/// dialog is the only trace the user sees.
fn fatal(detail: &str) -> ! {
    let text = text::text();
    win::error_box(text.app_name, &format!("{}\n{detail}", text.fatal_error));
    std::process::exit(1)
}

#[cfg(all(test, windows))]
mod tests {
    use super::forget_passport_sign_in;
    use crate::win::credentials;

    /// Against the real Credential Manager, under an identifier of its own.
    #[test]
    #[ignore = "writes to the user's Credential Manager"]
    fn a_start_removes_only_the_passport_sign_in() {
        let identifier = "io.github.capybara-sea.moongazer.sign-in-test";
        let prefix = format!("{identifier}/");
        let sign_in = format!("{prefix}HutaoDesktopOAuth/v1");
        let other = format!("{prefix}other");
        let saved = [
            credentials::write(&sign_in, b"made up"),
            credentials::write(&other, b"made up"),
        ];
        forget_passport_sign_in(identifier);
        let left = credentials::list(&prefix);
        let cleared = [credentials::remove(&sign_in), credentials::remove(&other)];
        assert!(saved.iter().chain(&cleared).all(Result::is_ok));
        assert_eq!(left.unwrap(), [(other, b"made up".to_vec())]);
    }
}
