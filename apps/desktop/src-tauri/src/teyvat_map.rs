// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! The official Teyvat Interactive Map in its own window, and the local
//! WebSocket bridge the exported Tampermonkey script connects to.

use std::net::SocketAddr;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, LazyLock};
use std::thread;
use std::time::Duration;

use anyhow::Context;
use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_dialog::DialogExt;
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::{mpsc, oneshot};
use tokio_tungstenite::accept_async;
use tokio_tungstenite::tungstenite::Message;

use crate::capture::map_live::live;
use crate::snapshots::Storage;

const MAP_LABEL: &str = "teyvat-map";
const OVERLAY_SCRIPT: &str = include_str!(concat!(env!("OUT_DIR"), "/map-overlay.js"));
const OVERLAY_NAMES: &str = include_str!(concat!(env!("OUT_DIR"), "/map-entity-names.json"));
const USERSCRIPT: &str = include_str!(concat!(env!("OUT_DIR"), "/map-userscript.js"));
const MAP_LIVE_INTERVAL: Duration = Duration::from_millis(80);
const BRIDGE_KEY: &str = "map.bridge";
const BRIDGE_PLACEHOLDER: &str = "\"__MOONGAZER_BRIDGE_URL__\"";

static NAMES_MESSAGE: LazyLock<String> =
    LazyLock::new(|| format!("{{\"kind\":\"names\",\"names\":{OVERLAY_NAMES}}}"));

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

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "camelCase")]
pub enum MapError {
    Webview(String),
    Save(String),
    Settings(String),
    OpenLink(String),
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

fn cursor_of(message: &str) -> Option<u64> {
    let value: serde_json::Value = serde_json::from_str(message).ok()?;
    value.get("cursor")?.as_u64()
}

fn deliver(webview: &WebviewWindow, message: &str) -> bool {
    webview
        .eval(format!(
            "window.__moongazerTeyvatDeliver && window.__moongazerTeyvatDeliver({message});"
        ))
        .is_ok()
}

fn deliver_names(webview: &WebviewWindow) -> bool {
    deliver(webview, &NAMES_MESSAGE)
}

/// Sends the current scene after each page load, then only packets after the
/// cursor the page acknowledged by receiving its snapshot. A page that falls
/// behind gets a fresh snapshot.
fn push_live_map(
    app: &AppHandle,
    webview: &WebviewWindow,
    page_loads: &AtomicU64,
    stop: &AtomicBool,
) {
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
                        if let Some(sequence) = cursor_of(&message) {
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

/// Opens the map in its own window, or brings the open window to the front.
/// Tauri requires an async command here: on Windows creating a window waits for
/// the main thread, which is the thread a synchronous command would be running on.
#[tauri::command]
pub async fn open_teyvat_map(app: AppHandle, site: MapSite, pinned: bool) -> Result<(), MapError> {
    if let Some(window) = app.get_webview_window(MAP_LABEL) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_always_on_top(pinned);
        let _ = window.set_focus();
        return Ok(());
    }
    let url = tauri::Url::parse(teyvat_map_url(site))
        .map_err(|err| MapError::Webview(err.to_string()))?;
    let page_loads = Arc::new(AtomicU64::new(0));
    let loads_for_page = page_loads.clone();
    let window = WebviewWindowBuilder::new(&app, MAP_LABEL, WebviewUrl::External(url))
        .title(crate::text::text().observatory)
        .inner_size(1100.0, 760.0)
        .center()
        .always_on_top(pinned)
        .focused(true)
        .initialization_script(OVERLAY_SCRIPT)
        .on_page_load(move |_window, payload| {
            if payload.event() == PageLoadEvent::Finished {
                loads_for_page.fetch_add(1, Ordering::Release);
            }
        })
        .build()?;
    let stop = Arc::new(AtomicBool::new(false));
    let stop_on_destroyed = stop.clone();
    window.on_window_event(move |event| {
        if matches!(event, tauri::WindowEvent::Destroyed) {
            stop_on_destroyed.store(true, Ordering::Relaxed);
        }
    });
    let thread_stop = stop.clone();
    let thread_window = window.clone();
    let thread_app = app.clone();
    if let Err(err) = thread::Builder::new()
        .name("moongazer-map-live".into())
        .spawn(move || push_live_map(&thread_app, &thread_window, &page_loads, &thread_stop))
    {
        let _ = window.close();
        return Err(MapError::Webview(err.to_string()));
    }
    Ok(())
}

/// Keeps the map window above other windows, when it is open.
#[tauri::command]
pub async fn set_teyvat_map_always_on_top(app: AppHandle, pinned: bool) -> Result<(), MapError> {
    if let Some(window) = app.get_webview_window(MAP_LABEL) {
        window.set_always_on_top(pinned)?;
    }
    Ok(())
}

/// The local WebSocket bridge's address, saved so the app listens on it again
/// after a restart and exported userscripts point at it.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct BridgeConfig {
    host: String,
    port: u16,
}

impl Default for BridgeConfig {
    fn default() -> Self {
        Self {
            host: "127.0.0.1".to_owned(),
            port: 17890,
        }
    }
}

impl BridgeConfig {
    fn parse(host: &str, port: u16) -> Result<Self, MapError> {
        let host = host.trim();
        if host.is_empty()
            || host
                .chars()
                .any(|c| c.is_whitespace() || c == '/' || c == '\\' || c == '"')
        {
            return Err(MapError::Settings("invalid host".into()));
        }
        if port == 0 {
            return Err(MapError::Settings("invalid port".into()));
        }
        let host = if host == "localhost" {
            "127.0.0.1"
        } else {
            host
        };
        Ok(Self {
            host: host.to_owned(),
            port,
        })
    }

    pub(crate) fn load(storage: &Storage) -> Self {
        storage
            .setting(BRIDGE_KEY)
            .and_then(|text| serde_json::from_str::<BridgeConfig>(&text).ok())
            .and_then(|config| BridgeConfig::parse(&config.host, config.port).ok())
            .unwrap_or_default()
    }

    fn browser_host(&self) -> String {
        match self.host.as_str() {
            "0.0.0.0" | "::" => "127.0.0.1".to_owned(),
            host if host.contains(':') && !host.starts_with('[') => format!("[{host}]"),
            host => host.to_owned(),
        }
    }

    /// The address the exported userscript connects to. Listening on every
    /// interface still has this computer's browser connect through loopback.
    fn script_url(&self) -> String {
        format!("ws://{}:{}", self.browser_host(), self.port)
    }
}

pub struct Bridge {
    requests: mpsc::UnboundedSender<BridgeRequest>,
}

struct BridgeRequest {
    config: BridgeConfig,
    reply: oneshot::Sender<Result<(), String>>,
}

enum BridgeEvent {
    Request(Option<BridgeRequest>),
    Accepted(std::io::Result<(TcpStream, SocketAddr)>),
}

impl Bridge {
    async fn configure(&self, config: BridgeConfig) -> Result<(), MapError> {
        let (reply, reply_rx) = oneshot::channel();
        self.requests
            .send(BridgeRequest { config, reply })
            .map_err(|_| MapError::Settings("the map bridge is not running".into()))?;
        reply_rx
            .await
            .map_err(|_| MapError::Settings("the map bridge is not running".into()))?
            .map_err(MapError::Settings)
    }
}

/// Starts the bridge manager on `config`; its first bind runs in the task.
pub fn start_bridge(app: AppHandle, config: BridgeConfig) -> Bridge {
    let (requests, receiver) = mpsc::unbounded_channel();
    tauri::async_runtime::spawn(run_bridge(app, receiver, config));
    Bridge { requests }
}

async fn bind_bridge(config: &BridgeConfig) -> Result<TcpListener, String> {
    TcpListener::bind((config.host.as_str(), config.port))
        .await
        .map_err(|err| err.to_string())
}

async fn run_bridge(
    app: AppHandle,
    mut requests: mpsc::UnboundedReceiver<BridgeRequest>,
    initial: BridgeConfig,
) {
    let mut current = initial.clone();
    let mut listener = match bind_bridge(&initial).await {
        Ok(listener) => {
            tracing::info!(
                host = %initial.host,
                port = initial.port,
                "the map bridge is listening"
            );
            Some(listener)
        }
        Err(err) => {
            tracing::warn!(
                error = %err,
                host = %initial.host,
                port = initial.port,
                "the map bridge could not listen"
            );
            None
        }
    };
    loop {
        let event = if let Some(active) = listener.as_ref() {
            tokio::select! {
                request = requests.recv() => BridgeEvent::Request(request),
                accepted = active.accept() => BridgeEvent::Accepted(accepted),
            }
        } else {
            match requests.recv().await {
                Some(request) => BridgeEvent::Request(Some(request)),
                None => break,
            }
        };
        match event {
            BridgeEvent::Request(None) => break,
            BridgeEvent::Request(Some(request)) => {
                let _ = listener.take();
                match bind_bridge(&request.config).await {
                    Ok(active) => {
                        tracing::info!(
                            host = %request.config.host,
                            port = request.config.port,
                            "the map bridge is listening"
                        );
                        current = request.config;
                        listener = Some(active);
                        let _ = request.reply.send(Ok(()));
                    }
                    Err(err) => {
                        tracing::warn!(
                            error = %err,
                            host = %request.config.host,
                            port = request.config.port,
                            "the map bridge could not listen"
                        );
                        listener = bind_bridge(&current).await.ok();
                        let _ = request.reply.send(Err(err));
                    }
                }
            }
            BridgeEvent::Accepted(Ok((stream, _))) => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    if let Err(err) = serve_bridge_connection(&app, stream).await {
                        tracing::debug!(error = %format!("{err:#}"), "a map bridge connection ended");
                    }
                });
            }
            BridgeEvent::Accepted(Err(err)) => {
                tracing::warn!(error = %err, "accepting a map bridge connection failed");
            }
        }
    }
}

async fn serve_bridge_connection(app: &AppHandle, stream: TcpStream) -> anyhow::Result<()> {
    let mut socket = accept_async(stream)
        .await
        .context("websocket handshake failed")?;
    live().set_active(capture_running(app));
    socket
        .send(Message::text(NAMES_MESSAGE.clone()))
        .await
        .context("sending the map names failed")?;
    let (mut cursor, snapshot) = live().snapshot();
    socket
        .send(Message::text(snapshot))
        .await
        .context("sending the map snapshot failed")?;
    loop {
        match tokio::time::timeout(MAP_LIVE_INTERVAL, socket.next()).await {
            Ok(Some(Ok(Message::Close(_)))) | Ok(None) => break,
            Ok(Some(Ok(Message::Ping(payload)))) => {
                socket
                    .send(Message::Pong(payload))
                    .await
                    .context("answering a ping failed")?;
            }
            Ok(Some(Ok(_))) => {}
            Ok(Some(Err(err))) => return Err(err).context("reading a map bridge message failed"),
            Err(_) => {}
        }
        live().set_active(capture_running(app));
        match live().messages_after(cursor) {
            Some(messages) => {
                for message in messages {
                    if let Some(next) = cursor_of(&message) {
                        cursor = next;
                    }
                    socket
                        .send(Message::text(message))
                        .await
                        .context("sending map data failed")?;
                }
            }
            None => {
                let (next, snapshot) = live().snapshot();
                cursor = next;
                socket
                    .send(Message::text(snapshot))
                    .await
                    .context("sending a map snapshot failed")?;
            }
        }
    }
    Ok(())
}

/// Opens the official Teyvat Interactive Map in the default browser.
#[tauri::command]
pub fn open_teyvat_map_page() -> Result<(), MapError> {
    crate::shell::open_url(TEYVAT_MAP_CN).map_err(MapError::OpenLink)
}

/// Writes the local userscript and opens it through Tampermonkey's installation page.
#[tauri::command]
pub async fn install_teyvat_map_script(storage: State<'_, Storage>) -> Result<(), MapError> {
    let script = bridge_userscript(&BridgeConfig::load(&storage))?;
    let path = std::env::temp_dir().join("moongazer-map.user.js");
    std::fs::write(&path, &script).map_err(|err| MapError::Save(err.to_string()))?;
    let url = local_install_url(&path)?;
    tracing::info!(
        bytes = script.len(),
        "map userscript prepared for installation"
    );
    crate::shell::open_url(url).map_err(MapError::OpenLink)
}

fn local_install_url(path: &std::path::Path) -> Result<String, MapError> {
    let file = tauri::Url::from_file_path(path)
        .map_err(|_| MapError::Save("the userscript path is not a file URL".into()))?;
    Ok(format!(
        "https://www.tampermonkey.net/script_installation.php#url={file}"
    ))
}

#[tauri::command]
pub async fn get_teyvat_map_bridge(storage: State<'_, Storage>) -> Result<BridgeConfig, MapError> {
    Ok(BridgeConfig::load(&storage))
}

#[tauri::command]
pub async fn set_teyvat_map_bridge(
    bridge: State<'_, Bridge>,
    storage: State<'_, Storage>,
    host: String,
    port: u16,
) -> Result<BridgeConfig, MapError> {
    let config = BridgeConfig::parse(&host, port)?;
    let previous = BridgeConfig::load(&storage);
    bridge.configure(config.clone()).await?;
    let saved = serde_json::to_string(&config).map_err(|err| MapError::Settings(err.to_string()));
    if let Err(err) = saved.and_then(|text| {
        storage
            .set_setting(BRIDGE_KEY, &text)
            .map_err(|err| MapError::Settings(format!("{err:?}")))
    }) {
        let _ = bridge.configure(previous).await;
        return Err(err);
    }
    Ok(config)
}

fn bridge_userscript(config: &BridgeConfig) -> Result<String, MapError> {
    let url = serde_json::to_string(&config.script_url())
        .map_err(|err| MapError::Settings(err.to_string()))?;
    if !USERSCRIPT.contains(BRIDGE_PLACEHOLDER) {
        return Err(MapError::Settings(
            "the userscript has no bridge address".into(),
        ));
    }
    Ok(USERSCRIPT.replacen(BRIDGE_PLACEHOLDER, &url, 1))
}

/// Saves the Tampermonkey script for the current bridge address; its path, or
/// `None` when the user cancels.
#[tauri::command]
pub async fn export_teyvat_map_script(
    app: AppHandle,
    storage: State<'_, Storage>,
) -> Result<Option<String>, MapError> {
    let script = bridge_userscript(&BridgeConfig::load(&storage))?;
    let dialog = app
        .dialog()
        .file()
        .add_filter("JavaScript", &["js"])
        .set_file_name("moongazer-map.user.js");
    let dialog = match app.get_webview_window("main") {
        Some(window) => dialog.set_parent(&window),
        None => dialog,
    };
    let Some(picked) = dialog.blocking_save_file() else {
        return Ok(None);
    };
    let path = picked
        .into_path()
        .map_err(|err| MapError::Save(err.to_string()))?;
    std::fs::write(&path, &script).map_err(|err| MapError::Save(err.to_string()))?;
    tracing::info!(bytes = script.len(), "map userscript exported");
    Ok(Some(path.display().to_string()))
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

    #[test]
    fn cursor_of_reads_the_cursor() {
        assert_eq!(cursor_of(r#"{"kind":"packets","cursor":7}"#), Some(7));
        assert_eq!(cursor_of(r#"{"kind":"status"}"#), None);
        assert_eq!(cursor_of("not json"), None);
    }

    #[test]
    fn bridge_addresses_normalize_for_listening_and_the_userscript() {
        let local = BridgeConfig::parse(" localhost ", 17890).expect("known host");
        assert_eq!(local.host, "127.0.0.1");
        assert_eq!(local.script_url(), "ws://127.0.0.1:17890");
        let all = BridgeConfig::parse("0.0.0.0", 20000).expect("known host");
        assert_eq!(all.script_url(), "ws://127.0.0.1:20000");
        let v6 = BridgeConfig::parse("::1", 20000).expect("known host");
        assert_eq!(v6.script_url(), "ws://[::1]:20000");
        let lan = BridgeConfig::parse("192.168.1.5", 17890).expect("known host");
        assert_eq!(lan.script_url(), "ws://192.168.1.5:17890");
        assert!(BridgeConfig::parse("", 1).is_err());
        assert!(BridgeConfig::parse("127.0.0.1", 0).is_err());
        assert!(BridgeConfig::parse("127.0.0.1/24", 1).is_err());
    }

    #[test]
    fn the_exported_script_has_the_metadata_and_bridge_address() {
        let config = BridgeConfig::parse("127.0.0.1", 18888).expect("known host");
        let script = bridge_userscript(&config).expect("userscript");
        assert!(script.starts_with("// ==UserScript=="));
        assert!(script.contains("// @match        https://act.mihoyo.com/ys/app/interactive-map*"));
        assert!(script.contains("const BRIDGE_URL = \"ws://127.0.0.1:18888\""));
        assert!(!script.contains("__MOONGAZER_BRIDGE_URL__"));
    }

    #[test]
    fn the_install_url_points_at_a_local_file() {
        let path = std::env::temp_dir().join("moongazer-map.user.js");
        let url = local_install_url(&path).expect("a local install URL");
        assert!(
            url.starts_with("https://www.tampermonkey.net/script_installation.php#url=file:///")
        );
        assert!(url.ends_with("/moongazer-map.user.js"));
    }
}
