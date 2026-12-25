// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! One check per process and route, independent of the webview's visibility and the
//! software updater. Only the manifest is read by the background task.

use std::path::{Path, PathBuf};
use std::time::Duration;

use anyhow::{Result, ensure};
use reqwest::{Client, Url};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::Mutex;

use super::{
    API_ROOT, Cached, Dataset, MAX_BYTES, Slot, now, read_json, request, store, valid_version,
};

const HOUR: u64 = 3600;

#[derive(Deserialize, Serialize)]
struct Entry {
    version: String,
}

#[derive(Deserialize, Serialize)]
struct Versions {
    #[serde(rename = "maps.spincrystals")]
    markers: Option<Entry>,
    #[serde(rename = "guides.characters")]
    guides: Option<Entry>,
    #[serde(rename = "gear.presets")]
    presets: Option<Entry>,
    /// Kept in the file for a later version that knows them: its ETag covers them too, so the
    /// server would not send them again.
    #[serde(flatten)]
    others: serde_json::Map<String, serde_json::Value>,
}

impl Versions {
    fn get(&self, kind: Dataset) -> Option<&str> {
        match kind {
            Dataset::Spincrystals => self.markers.as_ref(),
            Dataset::Characters => self.guides.as_ref(),
            Dataset::Gear => self.presets.as_ref(),
        }
        .map(|entry| entry.version.as_str())
        .filter(|v| valid_version(v))
    }
}

#[derive(Deserialize, Serialize)]
struct Manifest {
    root: String,
    checked_at: u64,
    etag: Option<String>,
    data: Versions,
}

impl Manifest {
    fn valid(&self, root: &Url) -> bool {
        self.root == root.as_str()
            && [Dataset::Spincrystals, Dataset::Characters, Dataset::Gear]
                .into_iter()
                .any(|kind| self.data.get(kind).is_some())
    }

    fn read(path: &Path, root: &Url) -> Option<Self> {
        let stored = read_json::<Self>(path, MAX_BYTES).and_then(|stored| {
            ensure!(
                stored.as_ref().is_none_or(|m| m.valid(root)),
                "invalid manifest"
            );
            Ok(stored)
        });
        stored.unwrap_or_else(|err| {
            tracing::warn!(error = %format!("{err:#}"), "public manifest cache unreadable");
            None
        })
    }
}

struct State {
    current: Option<Manifest>,
    attempted_at: Option<u64>,
}

impl State {
    fn remaining(&self, stamp: u64) -> u64 {
        self.attempted_at
            .and_then(|then| stamp.checked_sub(then))
            .map_or(0, |age| HOUR.saturating_sub(age))
    }

    /// The manifest while it still tells what the server has.
    fn fresh(&self, stamp: u64) -> Option<&Manifest> {
        self.current.as_ref().filter(|current| {
            stamp
                .checked_sub(current.checked_at)
                .is_some_and(|age| age < HOUR)
        })
    }

    fn target(&self, kind: Dataset, cached: Option<&Cached>, stamp: u64) -> Option<String> {
        let current = self.fresh(stamp)?;
        let version = current.data.get(kind)?;
        // A page may have already fetched fresher data on a cache miss.
        if let Some(old) = cached
            && old.checked_at > current.checked_at
            && old.data.version() != version
        {
            return None;
        }
        Some(version.to_owned())
    }
}

pub(super) struct Service {
    pub(super) client: Client,
    pub(super) root: Url,
    file: PathBuf,
    state: Mutex<State>,
    markers: Mutex<Slot>,
    guides: Mutex<Slot>,
    presets: Mutex<Slot>,
}

impl Service {
    pub(super) fn new(client: Client, root: Url, dir: PathBuf) -> Self {
        let file = dir.join("manifest.json");
        let current = Manifest::read(&file, &root);
        let attempted_at = current.as_ref().map(|m| m.checked_at);
        Self {
            client,
            root,
            file,
            state: Mutex::new(State {
                current,
                attempted_at,
            }),
            markers: Mutex::default(),
            guides: Mutex::default(),
            presets: Mutex::default(),
        }
    }

    pub(super) fn installed(&self, kind: Dataset) -> &Mutex<Slot> {
        match kind {
            Dataset::Spincrystals => &self.markers,
            Dataset::Characters => &self.guides,
            Dataset::Gear => &self.presets,
        }
    }

    /// Whether a manifest that is still good leaves the index out.
    pub(super) fn lacks(&self, kind: Dataset) -> bool {
        self.state.try_lock().is_ok_and(|state| {
            state
                .fresh(now())
                .is_some_and(|current| current.data.get(kind).is_none())
        })
    }

    async fn fetch(&self, state: &mut State, clock: impl FnOnce() -> u64) -> Result<()> {
        let etag = state.current.as_ref().and_then(|m| m.etag.as_deref());
        let url = self.root.join("manifest")?;
        let response = request::<Versions>(&self.client, url, etag).await;
        let stamp = clock();
        state.attempted_at = Some(stamp);
        if let Some((data, etag)) = response? {
            let next = Manifest {
                root: self.root.to_string(),
                checked_at: stamp,
                etag,
                data,
            };
            ensure!(next.valid(&self.root), "empty manifest");
            state.current = Some(next);
        } else if let Some(old) = &mut state.current {
            old.checked_at = stamp;
        }
        if let Some(current) = &state.current
            && let Err(err) = store(&self.file, current)
        {
            tracing::warn!(error = %format!("{err:#}"), "public manifest not cached");
        }
        Ok(())
    }

    /// Startup, the timer and a visible page can all reach the deadline at once.
    pub(super) async fn check(&self, mut clock: impl FnMut() -> u64) -> bool {
        let mut state = self.state.lock().await;
        if state.remaining(clock()) > 0 {
            return false;
        }
        if let Err(err) = self.fetch(&mut state, clock).await {
            // Keep the old ETag for the next poll. Pages use individual validation meanwhile.
            tracing::warn!(error = %format!("{err:#}"), "public manifest unavailable");
        }
        true
    }

    async fn check_notifying(&self, notify: impl FnOnce()) {
        if self.check(now).await {
            notify();
        }
    }

    pub(super) async fn target(
        &self,
        kind: Dataset,
        cached: Option<&Cached>,
        notify: impl FnOnce(),
    ) -> Option<String> {
        if cached.is_none() {
            // A first download has no local content to compare and must not wait for discovery.
            return self.state.try_lock().ok()?.target(kind, None, now());
        }
        self.check_notifying(notify).await;
        self.state.lock().await.target(kind, cached, now())
    }
}

pub(super) fn notify(app: &AppHandle) {
    let _ = app.emit("public-manifest-checked", ());
}

pub fn start(app: &AppHandle, dir: PathBuf) {
    let root = Url::parse(API_ROOT).expect("the built-in public API root is a valid URL");
    // reqwest is built without a crypto provider, and the first install wins.
    let _ = rustls::crypto::ring::default_provider().install_default();
    let Ok(client) = Client::builder()
        .user_agent(crate::user_agent::moongazer())
        .redirect(reqwest::redirect::Policy::none())
        .timeout(Duration::from_secs(12))
        .build()
    else {
        tracing::warn!("public data client unavailable");
        return;
    };
    app.manage(Service::new(client, root, dir));
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let service = app.state::<Service>();
        loop {
            service.check_notifying(|| notify(&app)).await;
            // Recheck the wall clock after suspend, without polling the network every minute.
            let wait = service.state.lock().await.remaining(now()).clamp(1, 60);
            tokio::time::sleep(Duration::from_secs(wait)).await;
        }
    });
}
