// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Snapshot commands: importing Leyline files, listing the history,
//! reading back kept exports, and auto sync's timelines. The database lives
//! in the app's local data directory, which the portable build keeps in
//! `app-data`.

use std::num::NonZeroU32;
use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};

use account::{Export, GoodFile, Keys, ParseError};
use serde::Serialize;
use storage::{Check, Db, Outcome, Session, Snapshot};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tokio::sync::{RwLock, RwLockReadGuard};

use crate::capture::service::AutoSync;

pub const DB_FILE: &str = "moongazer.db";

/// The database, or why it could not be opened. The app starts either way,
/// so the reason can be shown on the page.
pub struct Storage {
    dir: PathBuf,
    db: Mutex<Result<Db, String>>,
    live: Mutex<Option<Live>>,
    // Importers can parse in parallel, but a delete must not race an import already in flight.
    wish_imports: RwLock<()>,
}

/// The export auto sync holds now, which its newest batch led to: the page
/// gets it as it is, not rebuilt. Only auto sync sets one.
struct Live {
    batch: i64,
    json: String,
}

impl Storage {
    pub fn open(dir: PathBuf) -> Self {
        let db = Db::open(&dir.join(DB_FILE)).map_err(|err| {
            let message = format!("{err:#}");
            tracing::error!(error = %message, "opening the database failed");
            message
        });
        let storage = Self {
            dir,
            db: Mutex::new(db),
            live: Mutex::new(None),
            wish_imports: RwLock::default(),
        };
        storage.forget_old_causes();
        storage
    }

    fn lock(&self) -> MutexGuard<'_, Result<Db, String>> {
        self.db.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn live(&self) -> MutexGuard<'_, Option<Live>> {
        self.live.lock().unwrap_or_else(|e| e.into_inner())
    }
}

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "camelCase")]
pub enum SnapshotError {
    /// Not JSON, or a field of the wrong type; serde's message.
    Invalid(String),
    NotGood,
    UnsupportedVersion(u64),
    NotLeyline,
    Storage(String),
    /// Only the snapshot's summary is kept.
    NotKept,
    Save(String),
    OpenFolder(String),
    OpenLink(String),
}

impl From<ParseError> for SnapshotError {
    fn from(err: ParseError) -> Self {
        match err {
            ParseError::Json(err) => Self::Invalid(err.to_string()),
            ParseError::NotGood => Self::NotGood,
            ParseError::UnsupportedVersion(version) => Self::UnsupportedVersion(version),
            ParseError::NotLeyline => Self::NotLeyline,
        }
    }
}

fn storage_error(err: anyhow::Error) -> SnapshotError {
    SnapshotError::Storage(format!("{err:#}"))
}

#[derive(Serialize)]
pub struct Imported {
    outcome: Outcome,
    /// The file's distinct keys, for listing the ones the app has no name for.
    keys: Keys,
}

/// Imports one file. The page sends the file's modification time (unix
/// milliseconds) for a file without a time of its own.
#[tauri::command]
pub async fn import_snapshot(
    storage: State<'_, Storage>,
    text: String,
    modified_at: Option<i64>,
    confirmed: bool,
) -> Result<Imported, SnapshotError> {
    let check = if confirmed {
        Check::Confirmed
    } else {
        Check::Ask
    };
    import(&storage, &text, modified_at, check)
}

/// The snapshot an auto sync export went to.
pub struct Captured {
    /// False when the same content was stored already.
    pub saved: bool,
    /// The session it joined: a new one when the one asked for was over.
    pub session: Option<i64>,
}

/// Saves an export auto sync read (`text`, parsed as `export`), marked for
/// review when it looks wrong next to its account's snapshot before it.
pub fn import_capture(
    storage: &Storage,
    export: &Export,
    text: &str,
    session: Option<Session>,
) -> Option<Captured> {
    match save(storage, export, text, None, Check::Mark, session) {
        Ok(Outcome::Saved { snapshot }) => {
            if snapshot.review {
                tracing::warn!(
                    "the snapshot looks wrong next to the one before; marked for review"
                );
            }
            Some(Captured {
                saved: true,
                session: snapshot.session,
            })
        }
        Ok(Outcome::Duplicate { id, .. }) => Some(Captured {
            saved: false,
            session: match session {
                Some(Session::New) => Some(id),
                Some(Session::Of(login)) => Some(login),
                None => None,
            },
        }),
        // Never with `Check::Mark`.
        Ok(Outcome::NeedsConfirmation { .. }) => None,
        Err(err) => {
            tracing::error!(error = ?err, "saving the snapshot failed");
            None
        }
    }
}

fn import(
    storage: &Storage,
    text: &str,
    modified_at: Option<i64>,
    check: Check,
) -> Result<Imported, SnapshotError> {
    let export = account::parse(text.as_bytes())?;
    let outcome = save(storage, &export, text, modified_at, check, None)?;
    Ok(Imported {
        outcome,
        keys: export.keys(),
    })
}

fn save(
    storage: &Storage,
    export: &Export,
    text: &str,
    modified_at: Option<i64>,
    check: Check,
    session: Option<Session>,
) -> Result<Outcome, SnapshotError> {
    let now = now_ms();
    let taken_at = export.taken_at().or(modified_at).unwrap_or(now);
    let mut guard = storage.lock();
    let db = guard
        .as_mut()
        .map_err(|err| SnapshotError::Storage(err.clone()))?;
    let outcome = db
        .import(export, text.as_bytes(), taken_at, now, check, session)
        .map_err(storage_error)?;
    tracing::info!(
        bytes = text.len(),
        outcome = match outcome {
            Outcome::Saved { .. } => "saved",
            Outcome::Duplicate { .. } => "duplicate",
            Outcome::NeedsConfirmation { .. } => "needs confirmation",
        },
        "import finished"
    );
    Ok(outcome)
}

/// Keeps a snapshot auto sync marked for review.
#[tauri::command]
pub async fn keep_snapshot(storage: State<'_, Storage>, id: i64) -> Result<(), SnapshotError> {
    let guard = storage.lock();
    let db = guard
        .as_ref()
        .map_err(|err| SnapshotError::Storage(err.clone()))?;
    db.keep(id).map_err(storage_error)
}

/// Deletes a snapshot; a login snapshot takes its session's batches along.
#[tauri::command]
pub async fn delete_snapshot(storage: State<'_, Storage>, id: i64) -> Result<(), SnapshotError> {
    let mut guard = storage.lock();
    let db = guard
        .as_mut()
        .map_err(|err| SnapshotError::Storage(err.clone()))?;
    db.delete(id).map_err(storage_error)?;
    tracing::info!("snapshot deleted");
    Ok(())
}

/// Deletes an account: all its snapshots and `snapshots`, those without a UID
/// the list shows under it, with their sessions' batches; its wishes, challenge
/// records and wish key; and its planner, tasks, reminder settings, followed items and
/// artifact builds. `uid`
/// `None` is the snapshots of no account. False, deleting nothing, while wishes
/// are read or imported: they could write some of the account's back.
#[tauri::command]
pub async fn delete_account(
    sync: State<'_, AutoSync>,
    uid: Option<u64>,
    snapshots: Vec<i64>,
) -> Result<bool, SnapshotError> {
    let settings: Vec<String> = uid
        .map(|uid| {
            vec![
                crate::planner::key(uid),
                crate::tasks::key(uid),
                crate::reminders::key(uid),
                crate::materials::key(uid),
                crate::gear::key(uid),
                crate::wishes::read_at_key(uid),
            ]
        })
        .unwrap_or_default();
    sync.delete_account(uid, snapshots, settings).await
}

impl Storage {
    /// Deletes an account as `delete_account` says; how many snapshots went,
    /// or `None` while a wish import may still write.
    pub fn delete_account(
        &self,
        uid: Option<u64>,
        snapshots: &[i64],
        settings: &[String],
    ) -> Result<Option<usize>, SnapshotError> {
        let Ok(_guard) = self.wish_imports.try_write() else {
            return Ok(None);
        };
        self.with_db(|db| db.delete_account(uid, snapshots, settings))
            .map(Some)
    }

    /// Hold from the start of a wish import through its final local database
    /// write.
    pub async fn begin_wish_import(&self) -> RwLockReadGuard<'_, ()> {
        self.wish_imports.read().await
    }

    /// None when a previously started import may still write. Never wait and then
    /// delete what its user just imported under an earlier confirmation.
    pub fn delete_wish_archive(
        &self,
        uid: u64,
        ordinary: &[u64],
        ugc: &[u64],
    ) -> Result<Option<bool>, SnapshotError> {
        let Ok(_guard) = self.wish_imports.try_write() else {
            return Ok(None);
        };
        self.with_db(|db| db.delete_wish_archive(uid, ordinary, ugc))
            .map(Some)
    }

    /// Runs `f` on the database.
    pub fn with_db<T>(
        &self,
        f: impl FnOnce(&mut Db) -> anyhow::Result<T>,
    ) -> Result<T, SnapshotError> {
        let mut guard = self.lock();
        let db = guard
            .as_mut()
            .map_err(|err| SnapshotError::Storage(err.clone()))?;
        f(db).map_err(storage_error)
    }

    /// A stored setting; `None` when unset.
    pub fn read_setting(&self, key: &str) -> Result<Option<String>, SnapshotError> {
        let guard = self.lock();
        let db = guard
            .as_ref()
            .map_err(|err| SnapshotError::Storage(err.clone()))?;
        db.setting(key).map_err(storage_error)
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<(), SnapshotError> {
        let guard = self.lock();
        let db = guard
            .as_ref()
            .map_err(|err| SnapshotError::Storage(err.clone()))?;
        db.set_setting(key, value).map_err(storage_error)
    }

    /// A stored setting; `None` when unset or when the database is
    /// unavailable.
    pub fn setting(&self, key: &str) -> Option<String> {
        let guard = self.lock();
        let db = guard.as_ref().ok()?;
        db.setting(key).unwrap_or_else(|err| {
            tracing::error!(error = %format!("{err:#}"), key, "reading a setting failed");
            None
        })
    }

    /// The kept exports of `uid`'s snapshots, newest first, each read when
    /// asked for, so a caller that stops early reads no more.
    pub fn kept_exports(&self, uid: u64) -> impl Iterator<Item = Vec<u8>> + '_ {
        let ids: Vec<i64> = {
            let guard = self.lock();
            let list = guard.as_ref().ok().and_then(|db| db.list().ok());
            list.unwrap_or_default()
                .into_iter()
                .filter(|s| s.id > 0 && s.has_raw && s.uid == Some(uid))
                .map(|s| s.id)
                .collect()
        };
        ids.into_iter().filter_map(|id| {
            let guard = self.lock();
            guard.as_ref().ok()?.raw(id).ok()?
        })
    }

    /// Stores a batch of `session`'s changes, which lead to `export`, read
    /// at `at`, with the messages that led to it (`causes`, their JSON). Its
    /// id; `None` when the session's login snapshot is gone.
    pub fn append_batch(
        &self,
        session: i64,
        at: i64,
        export: &Export,
        changes: &[account::delta::Change],
        causes: Option<&[u8]>,
    ) -> Result<Option<i64>, String> {
        let json = serde_json::to_vec(changes).map_err(|err| err.to_string())?;
        let summary = export.summary();
        let guard = self.lock();
        let db = guard.as_ref().map_err(Clone::clone)?;
        db.append_batch(session, at, &summary, &export.content_hash, &json, causes)
            .map_err(|err| format!("{err:#}"))
    }

    /// Forgets the messages that led to the batches read over 30 days ago:
    /// on opening, and as each login settles.
    pub fn forget_old_causes(&self) {
        const KEPT_MS: i64 = 30 * 24 * 60 * 60 * 1000;
        let guard = self.lock();
        let Ok(db) = guard.as_ref() else {
            return;
        };
        match db.forget_causes(now_ms() - KEPT_MS) {
            Ok(0) => {}
            Ok(batches) => tracing::info!(batches, "old batch causes forgotten"),
            Err(err) => tracing::error!(error = %format!("{err:#}"), "forgetting causes failed"),
        }
    }

    /// Makes `json`, the export batch `batch` led to, the live point. Its
    /// head row.
    pub fn set_live(&self, batch: i64, json: String) -> Option<Snapshot> {
        *self.live() = Some(Live { batch, json });
        let guard = self.lock();
        let head = guard.as_ref().ok()?.head(batch).unwrap_or_else(|err| {
            tracing::error!(error = %format!("{err:#}"), "reading a batch failed");
            None
        })?;
        Some(Snapshot {
            live: true,
            has_raw: true,
            ..head
        })
    }

    /// The live point is gone: a snapshot holds it now, or the login ended.
    /// Whether there was one.
    pub fn clear_live(&self) -> bool {
        self.live().take().is_some()
    }
}

/// Every snapshot and every session's head row, newest first.
#[tauri::command]
pub async fn list_snapshots(storage: State<'_, Storage>) -> Result<Vec<Snapshot>, SnapshotError> {
    let mut list = {
        let guard = storage.lock();
        let db = guard
            .as_ref()
            .map_err(|err| SnapshotError::Storage(err.clone()))?;
        db.list().map_err(storage_error)?
    };
    if let Some(live) = storage.live().as_ref() {
        for row in list.iter_mut().filter(|row| row.id == -live.batch) {
            row.live = true;
            row.has_raw = true;
        }
    }
    Ok(list)
}

/// The original export of a snapshot, or `None` once it is no longer kept.
/// A head row's (negative id) is rebuilt, or the one held when it is live.
#[tauri::command]
pub async fn snapshot_export(
    storage: State<'_, Storage>,
    id: i64,
) -> Result<Option<String>, SnapshotError> {
    export_text(&storage, id)
}

fn export_text(storage: &Storage, id: i64) -> Result<Option<String>, SnapshotError> {
    if id < 0 {
        // Not logged: one comes every 15 s while playing.
        return head_export(storage, id);
    }
    let text = {
        let raw = {
            let guard = storage.lock();
            let db = guard
                .as_ref()
                .map_err(|err| SnapshotError::Storage(err.clone()))?;
            db.raw(id).map_err(storage_error)?
        };
        raw.map(String::from_utf8)
            .transpose()
            .map_err(|err| SnapshotError::Storage(err.to_string()))?
    };
    tracing::info!(bytes = text.as_ref().map(String::len), "export read");
    Ok(text)
}

fn head_export(storage: &Storage, id: i64) -> Result<Option<String>, SnapshotError> {
    let Some(batch) = id.checked_neg() else {
        return Ok(None);
    };
    if let Some(live) = storage.live().as_ref().filter(|live| live.batch == batch) {
        return Ok(Some(live.json.clone()));
    }
    // Only reading happens under the lock; the rebuild runs outside it.
    let parts = {
        let guard = storage.lock();
        let db = guard
            .as_ref()
            .map_err(|err| SnapshotError::Storage(err.clone()))?;
        db.rebuild_parts(batch).map_err(storage_error)?
    };
    let Some(parts) = parts else {
        return Ok(None);
    };
    let batches = parts.batches.len();
    let text = account::delta::rebuild(
        &parts.base,
        parts.batches.iter().map(Vec::as_slice),
        parts.at,
        &parts.content_hash,
    )
    .map_err(|err| {
        tracing::error!(error = %err, batches, "rebuilding an export failed");
        SnapshotError::Storage(err.to_string())
    })?;
    tracing::info!(batches, "export rebuilt");
    Ok(Some(text))
}

/// Where a GOOD file went, and how many of each it lists.
#[derive(Debug, Serialize)]
pub struct GoodExported {
    path: String,
    characters: usize,
    weapons: usize,
    artifacts: usize,
}

/// Writes a snapshot, head rows included, as a plain GOOD file where the user
/// picks; `None` when they cancel.
#[tauri::command]
pub async fn export_good_file(
    app: AppHandle,
    storage: State<'_, Storage>,
    id: i64,
    file_name: String,
) -> Result<Option<GoodExported>, SnapshotError> {
    let file = good_file(&storage, id)?;
    let mut dialog = app
        .dialog()
        .file()
        .set_file_name(&file_name)
        .add_filter("GOOD", &["json"]);
    if let Some(window) = app.get_webview_window("main") {
        dialog = dialog.set_parent(&window);
    }
    let Some(picked) = dialog.blocking_save_file() else {
        return Ok(None);
    };
    let path = picked
        .into_path()
        .map_err(|err| SnapshotError::Save(err.to_string()))?;
    std::fs::write(&path, &file.json).map_err(|err| SnapshotError::Save(err.to_string()))?;
    tracing::info!(
        characters = file.characters,
        weapons = file.weapons,
        artifacts = file.artifacts,
        "GOOD file exported"
    );
    Ok(Some(GoodExported {
        path: path.display().to_string(),
        characters: file.characters,
        weapons: file.weapons,
        artifacts: file.artifacts,
    }))
}

fn good_file(storage: &Storage, id: i64) -> Result<GoodFile, SnapshotError> {
    let text = export_text(storage, id)?.ok_or(SnapshotError::NotKept)?;
    account::good_file(&text, "Moongazer").map_err(|err| SnapshotError::Storage(err.to_string()))
}

/// An auto sync session's batches, oldest first: a JSON array of
/// `{id, at, changes}`, each `changes` as stored.
#[tauri::command]
pub async fn session_timeline(
    storage: State<'_, Storage>,
    session: i64,
) -> Result<String, SnapshotError> {
    let batches = {
        let guard = storage.lock();
        let db = guard
            .as_ref()
            .map_err(|err| SnapshotError::Storage(err.clone()))?;
        db.timeline(session).map_err(storage_error)?
    };
    let mut json = String::from("[");
    for (index, batch) in batches.iter().enumerate() {
        if index > 0 {
            json.push(',');
        }
        let changes = std::str::from_utf8(&batch.changes)
            .map_err(|err| SnapshotError::Storage(err.to_string()))?;
        json.push_str(&format!(
            r#"{{"id":{},"at":{},"changes":{changes}}}"#,
            batch.id, batch.at
        ));
    }
    json.push(']');
    tracing::info!(batches = batches.len(), bytes = json.len(), "timeline read");
    Ok(json)
}

/// The log folder, under the data folder in both builds (portable: in
/// `app-data`).
#[tauri::command]
pub fn open_log_dir(app: tauri::AppHandle) -> Result<(), SnapshotError> {
    let dir = tauri::Manager::path(&app)
        .app_log_dir()
        .map_err(|err| SnapshotError::OpenFolder(err.to_string()))?;
    crate::shell::open_path(&dir).map_err(|err| SnapshotError::OpenFolder(err.to_string()))
}

#[tauri::command]
pub fn open_data_dir(storage: State<'_, Storage>) -> Result<(), SnapshotError> {
    crate::shell::open_path(&storage.dir).map_err(|err| SnapshotError::OpenFolder(err.to_string()))
}

/// The project's page (`repository` in the root Cargo.toml). The web page
/// passes no address, so this opens nothing else.
#[tauri::command]
pub fn open_homepage() -> Result<(), SnapshotError> {
    crate::shell::open_url(env!("CARGO_PKG_REPOSITORY"))
        .map_err(|err| SnapshotError::OpenLink(err.to_string()))
}

/// The QQ group's invite link; fixed here like the homepage.
const GROUP_CHAT: &str = "https://qm.qq.com/q/knbjLmXja0";

#[tauri::command]
pub fn open_group_chat() -> Result<(), SnapshotError> {
    crate::shell::open_url(GROUP_CHAT).map_err(|err| SnapshotError::OpenLink(err.to_string()))
}

/// The QQ channel's share link; fixed here like the homepage.
const CHANNEL: &str = "https://pd.qq.com/s/0ed4duqwl5";

#[tauri::command]
pub fn open_channel() -> Result<(), SnapshotError> {
    crate::shell::open_url(CHANNEL).map_err(|err| SnapshotError::OpenLink(err.to_string()))
}

/// The Bilibili page the anecdotes guide is drawn from, credited on the
/// anecdotes page; fixed here like the homepage.
const TRAVELERS_TALES: &str = "https://www.bilibili.com/toy/genshin-travelers-tales";

#[tauri::command]
pub fn open_travelers_tales() -> Result<(), SnapshotError> {
    crate::shell::open_url(TRAVELERS_TALES).map_err(|err| SnapshotError::OpenLink(err.to_string()))
}

#[tauri::command]
pub fn open_spincrystal_map(marker_id: NonZeroU32) -> Result<(), SnapshotError> {
    crate::shell::open_url(spincrystal_map_url(marker_id))
        .map_err(|err| SnapshotError::OpenLink(err.to_string()))
}

fn spincrystal_map_url(marker_id: NonZeroU32) -> String {
    format!("https://yuanshen.site/?id={marker_id}")
}

/// The Lunar Arcana exchange site (BetterGI's); fixed here like the homepage.
const ARCANA_EXCHANGE: &str = "https://lunar.bettergi.com/";

/// Opens the exchange site with the Box code and UID after `#`, which the
/// browser keeps from the site's server; the site fills its import with them.
/// Without a code it opens the site alone.
#[tauri::command]
pub fn open_arcana_exchange(code: Option<String>, uid: Option<u64>) -> Result<(), SnapshotError> {
    let url = arcana_exchange_url(code.as_deref(), uid)
        .ok_or_else(|| SnapshotError::OpenLink("not a Box code".into()))?;
    crate::shell::open_url(url).map_err(|err| SnapshotError::OpenLink(err.to_string()))
}

/// Only the Box code's own letters go into the address, so the page cannot
/// put anything else there.
fn arcana_exchange_url(code: Option<&str>, uid: Option<u64>) -> Option<String> {
    const LETTERS: &[u8] = b"23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    let Some(code) = code else {
        return Some(ARCANA_EXCHANGE.to_owned());
    };
    if code.is_empty() || code.len() > 64 || !code.bytes().all(|b| LETTERS.contains(&b)) {
        return None;
    }
    let uid = uid.map(|uid| format!("&uid={uid}")).unwrap_or_default();
    Some(format!(
        "{ARCANA_EXCHANGE}#import={code}{uid}&from=moongazer"
    ))
}

/// The page chooses a guide site and a search term. Only these addresses can be opened.
#[derive(serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum GuideSite {
    Bilibili,
    Youtube,
    Miyoushe,
    Hoyolab,
}

#[tauri::command]
pub fn open_guide_search(site: GuideSite, keyword: String) -> Result<(), SnapshotError> {
    let url = guide_search_url(site, &keyword)?;
    crate::shell::open_url(url.as_str()).map_err(|err| SnapshotError::OpenLink(err.to_string()))
}

fn guide_search_url(site: GuideSite, keyword: &str) -> Result<reqwest::Url, SnapshotError> {
    let (address, query) = match site {
        GuideSite::Bilibili => ("https://search.bilibili.com/all", "keyword"),
        GuideSite::Youtube => ("https://www.youtube.com/results", "search_query"),
        GuideSite::Miyoushe => ("https://www.miyoushe.com/ys/search", "keyword"),
        GuideSite::Hoyolab => ("https://www.hoyolab.com/search", "keyword"),
    };
    reqwest::Url::parse_with_params(address, [(query, keyword)])
        .map_err(|err| SnapshotError::OpenLink(err.to_string()))
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| {
            i64::try_from(elapsed.as_millis()).unwrap_or(i64::MAX)
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_map_opens_only_a_positive_marker_id() {
        assert_eq!(
            spincrystal_map_url(NonZeroU32::new(42).unwrap()),
            "https://yuanshen.site/?id=42"
        );
        for invalid in ["0", "-1", "1.5", r#""1&x=2""#] {
            assert!(serde_json::from_str::<NonZeroU32>(invalid).is_err());
        }
    }

    #[test]
    fn delete_wish_archive_refuses_a_local_import_still_being_prepared() {
        let storage = Storage {
            dir: PathBuf::new(),
            db: Mutex::new(Ok(Db::open_in_memory().unwrap())),
            live: Mutex::new(None),
            wish_imports: RwLock::default(),
        };
        tauri::async_runtime::block_on(async {
            let import = storage.begin_wish_import().await;
            assert_eq!(storage.delete_wish_archive(1, &[1], &[]).unwrap(), None);
            drop(import);
            assert_eq!(
                storage.delete_wish_archive(1, &[1], &[]).unwrap(),
                Some(false)
            );
        });
    }

    #[test]
    fn delete_wish_archive_refuses_an_import_waiting_for_its_rows() {
        use std::sync::Arc;
        use tokio::sync::oneshot;

        let storage = Arc::new(Storage {
            dir: PathBuf::new(),
            db: Mutex::new(Ok(Db::open_in_memory().unwrap())),
            live: Mutex::new(None),
            wish_imports: RwLock::default(),
        });
        let wish = |id| storage::Wish {
            id,
            gacha_type: 301,
            item_id: 11_301,
            name: String::new(),
            item_type: String::new(),
            time: i64::try_from(id).unwrap_or(0),
        };
        storage.with_db(|db| db.add_wishes(1, &[wish(1)])).unwrap();
        tauri::async_runtime::block_on(async {
            let (ready, held) = oneshot::channel();
            let (finish, rows) = oneshot::channel();
            let importer = Arc::clone(&storage);
            let pending = tauri::async_runtime::spawn(async move {
                let _import = importer.begin_wish_import().await;
                ready.send(()).unwrap();
                rows.await.unwrap();
                importer.with_db(|db| db.add_wishes(1, &[wish(2)])).unwrap();
            });
            held.await.unwrap();
            assert_eq!(storage.delete_wish_archive(1, &[1], &[]).unwrap(), None);
            finish.send(()).unwrap();
            pending.await.unwrap();
            assert_eq!(
                storage.delete_wish_archive(1, &[1], &[]).unwrap(),
                Some(false)
            );
            assert_eq!(storage.with_db(|db| db.wish_count(1)).unwrap(), 2);
        });
    }

    /// A synthetic export with `weapons` weapons.
    fn leyline(weapons: usize) -> String {
        let weapon = serde_json::json!({
            "key": "FakeBlade", "level": 1, "ascension": 0, "refinement": 1,
            "location": "", "lock": false, "gi_guid": "101"
        });
        serde_json::json!({
            "format": "GOOD", "version": 3, "source": "Moongazer", "leyline": 1,
            "timestamp": 1_000 + weapons,
            "weapons": vec![weapon; weapons],
            "gi_player": {"uid": 111_111_111}
        })
        .to_string()
    }

    #[test]
    fn a_good_file_is_made_from_kept_rebuilt_and_live_snapshots() {
        let storage = Storage {
            dir: PathBuf::new(),
            db: Mutex::new(Ok(Db::open_in_memory().unwrap())),
            live: Mutex::new(None),
            wish_imports: RwLock::default(),
        };
        let (first, second) = (leyline(1), leyline(2));
        let parse = |text: &str| account::parse(text.as_bytes()).unwrap();
        let (old, new) = (parse(&first), parse(&second));
        let session = import_capture(&storage, &old, &first, Some(Session::New))
            .and_then(|captured| captured.session)
            .unwrap();
        let changes = account::delta::diff(&old.value, &new.value);
        let batch = storage
            .append_batch(session, 1_002, &new, &changes, None)
            .unwrap()
            .unwrap();
        let weapons = |id| {
            let file = good_file(&storage, id).unwrap();
            assert!(!file.json.contains("gi_"));
            file.weapons
        };
        assert_eq!(weapons(session), 1);
        assert_eq!(weapons(-batch), 2);
        storage.set_live(batch + 1, leyline(3));
        assert_eq!(weapons(-batch - 1), 3);
        assert!(matches!(
            good_file(&storage, session + 1),
            Err(SnapshotError::NotKept)
        ));
    }

    #[test]
    fn guide_search_keeps_the_keyword_in_one_query_parameter() {
        let keyword = "a&b=c +#d % \u{6210}\u{5c31}";
        for (site, host, path, query) in [
            ("bilibili", "search.bilibili.com", "/all", "keyword"),
            ("youtube", "www.youtube.com", "/results", "search_query"),
            ("miyoushe", "www.miyoushe.com", "/ys/search", "keyword"),
            ("hoyolab", "www.hoyolab.com", "/search", "keyword"),
        ] {
            let site = serde_json::from_value(serde_json::json!(site)).expect("known guide site");
            let url = guide_search_url(site, keyword).expect("a fixed address parses");
            assert_eq!(url.scheme(), "https");
            assert_eq!(url.host_str(), Some(host));
            assert_eq!(url.path(), path);
            let pairs: Vec<_> = url.query_pairs().into_owned().collect();
            assert_eq!(pairs, [(query.to_owned(), keyword.to_owned())]);
            assert_eq!(url.fragment(), None);
        }
    }

    #[test]
    fn the_exchange_link_carries_only_a_box_code_and_uid() {
        assert_eq!(arcana_exchange_url(None, Some(1)).unwrap(), ARCANA_EXCHANGE);
        assert_eq!(
            arcana_exchange_url(Some("J7BG8AK4AALH4"), Some(112_345_678)).unwrap(),
            "https://lunar.bettergi.com/#import=J7BG8AK4AALH4&uid=112345678&from=moongazer"
        );
        assert_eq!(
            arcana_exchange_url(Some("J7BG"), None).unwrap(),
            "https://lunar.bettergi.com/#import=J7BG&from=moongazer"
        );
        for bad in ["", "J7BG&uid=1", "j7bg", "J7B0", &"2".repeat(65)] {
            assert_eq!(arcana_exchange_url(Some(bad), None), None, "{bad}");
        }
    }
}
