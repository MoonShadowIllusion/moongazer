// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! The official Teyvat Interactive Map in a webview beside the app's pages.

use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};
use std::thread;
use std::time::Duration;

use serde::Serialize;
use tauri::webview::PageLoadEvent;
use tauri::{
    AppHandle, LogicalPosition, LogicalSize, Manager, Position, Rect, Size, State, Webview,
    WebviewBuilder, WebviewUrl, Wry,
};

const MAIN_WINDOW: &str = "main";
const MAP_LABEL: &str = "teyvat-map";
const OVERLAY_SCRIPT: &str = include_str!(concat!(env!("OUT_DIR"), "/map-overlay.js"));
const OVERLAY_NAMES: &str = include_str!(concat!(env!("OUT_DIR"), "/map-entity-names.json"));
const MAP_LIVE_INTERVAL: Duration = Duration::from_millis(80);

/// The official Teyvat Interactive Map, hosted by the Observatory (Miyoushe)
/// in China and by HoYoLAB elsewhere. Fixed here like the homepage.
const TEYVAT_MAP_CN: &str = "https://act.mihoyo.com/ys/app/interactive-map";
const TEYVAT_MAP_GLOBAL: &str =
    "https://act.hoyolab.com/ys/app/interactive-map/index.html?lang=en-us";

/// The page chooses the map that matches the interface language. Only these
/// two addresses can be shown.
#[derive(Debug, Clone, Copy, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MapSite {
    Miyoushe,
    Hoyolab,
}

/// The placeholder's rectangle in logical pixels, from the main page's top
/// left corner. Tauri scales it for the window's display.
#[derive(Debug, Clone, Copy, serde::Deserialize)]
pub struct MapBounds {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

impl MapBounds {
    fn rect(self) -> Rect {
        Rect {
            position: Position::Logical(LogicalPosition::new(self.x, self.y)),
            size: Size::Logical(LogicalSize::new(self.width, self.height)),
        }
    }
}

#[derive(Default)]
pub struct TeyvatMap(Mutex<OpenMap>);

#[derive(Default)]
struct OpenMap {
    webview: Option<Webview<Wry>>,
    /// Set when the map closes so its delivery thread can stop.
    stop: Option<Arc<AtomicBool>>,
}

impl TeyvatMap {
    fn lock(&self) -> MutexGuard<'_, OpenMap> {
        self.0.lock().unwrap_or_else(|e| e.into_inner())
    }
}

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "camelCase")]
pub enum MapError {
    Window(String),
    Webview(String),
}

impl From<tauri::Error> for MapError {
    fn from(err: tauri::Error) -> Self {
        Self::Webview(err.to_string())
    }
}

fn teyvat_map_url(site: MapSite) -> &'static str {
    match site {
        MapSite::Miyoushe => TEYVAT_MAP_CN,
        MapSite::Hoyolab => TEYVAT_MAP_GLOBAL,
    }
}

fn capture_running(app: &AppHandle) -> bool {
    use crate::capture::service::{AutoSync, Phase};

    app.try_state::<AutoSync>()
        .is_some_and(|sync| !matches!(sync.status().phase, Phase::Off | Phase::Interrupted))
}

fn deliver(webview: &Webview<Wry>, message: &str) -> bool {
    webview
        .eval(format!(
            "window.__moongazerTeyvatDeliver && window.__moongazerTeyvatDeliver({message});"
        ))
        .is_ok()
}

fn deliver_names(webview: &Webview<Wry>) -> bool {
    let message = format!("{{\"kind\":\"names\",\"names\":{OVERLAY_NAMES}}}");
    deliver(webview, &message)
}

/// Sends the current scene after each page load, then only packets after the
/// cursor the page acknowledged by receiving its snapshot. A page that falls
/// behind gets a fresh snapshot.
fn push_live_map(
    app: &AppHandle,
    webview: &Webview<Wry>,
    page_loads: &AtomicU64,
    stop: &AtomicBool,
) {
    use crate::capture::map_live::live;

    let mut loaded = 0;
    let mut cursor: Option<u64> = None;
    let mut names_sent = false;
    let mut previous_active = false;

    while !stop.load(Ordering::Relaxed) {
        let active = capture_running(app);
        live().set_active(active);
        let loads = page_loads.load(Ordering::Acquire);
        let reloaded = loads != loaded;
        if reloaded {
            loaded = loads;
            names_sent = false;
        }
        if loads == 0 {
            previous_active = active;
            thread::sleep(MAP_LIVE_INTERVAL);
            continue;
        }
        let needs_snapshot = reloaded || cursor.is_none() || (active && !previous_active);
        if needs_snapshot {
            if !names_sent {
                names_sent = deliver_names(webview);
            }
            let (sequence, text) = live().snapshot();
            if names_sent && deliver(webview, &text) {
                cursor = Some(sequence);
            } else {
                cursor = None;
            }
        } else if let Some(after) = cursor {
            match live().messages_after(after) {
                Some(messages) => {
                    let mut next = after;
                    let mut delivered = true;
                    for message in messages {
                        if !deliver(webview, &message) {
                            delivered = false;
                            break;
                        }
                        if let Ok(value) = serde_json::from_str::<serde_json::Value>(&message)
                            && let Some(sequence) = value.get("cursor").and_then(|v| v.as_u64())
                        {
                            next = sequence;
                        }
                    }
                    cursor = delivered.then_some(next);
                }
                None => {
                    let (sequence, text) = live().snapshot();
                    cursor = deliver(webview, &text).then_some(sequence);
                }
            }
        }
        previous_active = active;
        thread::sleep(MAP_LIVE_INTERVAL);
    }
}

/// Shows the map in `bounds`, or moves the open map there. Tauri requires an
/// async command here: on Windows `add_child` waits for the main thread, which
/// is the thread a synchronous command would be running on.
#[tauri::command]
pub async fn open_teyvat_map(
    app: AppHandle,
    map: State<'_, TeyvatMap>,
    site: MapSite,
    bounds: MapBounds,
) -> Result<(), MapError> {
    let mut current = map.lock();
    let rect = bounds.rect();
    if let Some(webview) = current.webview.as_ref() {
        webview.set_bounds(rect)?;
        webview.set_focus()?;
        return Ok(());
    }
    let window = app
        .get_window(MAIN_WINDOW)
        .ok_or_else(|| MapError::Window("the main window is missing".into()))?;
    let url = tauri::Url::parse(teyvat_map_url(site))
        .map_err(|err| MapError::Webview(err.to_string()))?;
    let page_loads = Arc::new(AtomicU64::new(0));
    let loads_for_page = page_loads.clone();
    let builder = WebviewBuilder::new(MAP_LABEL, WebviewUrl::External(url))
        .focused(true)
        .initialization_script(OVERLAY_SCRIPT)
        .on_page_load(move |_webview, payload| {
            if payload.event() == PageLoadEvent::Finished {
                loads_for_page.fetch_add(1, Ordering::Release);
            }
        });
    let webview = window.add_child(builder, rect.position, rect.size)?;
    let stop = Arc::new(AtomicBool::new(false));
    let thread_stop = stop.clone();
    let thread_webview = webview.clone();
    let thread_app = app.clone();
    if let Err(err) = thread::Builder::new()
        .name("moongazer-map-live".into())
        .spawn(move || push_live_map(&thread_app, &thread_webview, &page_loads, &thread_stop))
    {
        let _ = webview.close();
        return Err(MapError::Webview(err.to_string()));
    }
    current.webview = Some(webview);
    current.stop = Some(stop);
    Ok(())
}

/// Follows the placeholder when the window or the pane changes size. A late
/// resize after the map was closed is ignored.
#[tauri::command]
pub async fn resize_teyvat_map(
    map: State<'_, TeyvatMap>,
    bounds: MapBounds,
) -> Result<(), MapError> {
    let current = map.lock();
    let Some(webview) = current.webview.as_ref() else {
        return Ok(());
    };
    webview.set_bounds(bounds.rect())?;
    Ok(())
}

#[tauri::command]
pub async fn set_teyvat_map_visible(
    map: State<'_, TeyvatMap>,
    visible: bool,
) -> Result<(), MapError> {
    let current = map.lock();
    let Some(webview) = current.webview.as_ref() else {
        return Ok(());
    };
    if visible {
        webview.show()?;
    } else {
        webview.hide()?;
    }
    Ok(())
}

#[tauri::command]
pub async fn close_teyvat_map(map: State<'_, TeyvatMap>) -> Result<(), MapError> {
    let mut current = map.lock();
    if let Some(stop) = current.stop.take() {
        stop.store(true, Ordering::Relaxed);
    }
    if let Some(webview) = current.webview.take() {
        webview.close()?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_map_uses_the_site_for_the_interface_language() {
        for (site, url) in [
            ("miyoushe", "https://act.mihoyo.com/ys/app/interactive-map"),
            (
                "hoyolab",
                "https://act.hoyolab.com/ys/app/interactive-map/index.html?lang=en-us",
            ),
        ] {
            let site: MapSite =
                serde_json::from_value(serde_json::json!(site)).expect("known map site");
            assert_eq!(teyvat_map_url(site), url);
        }
    }
}
