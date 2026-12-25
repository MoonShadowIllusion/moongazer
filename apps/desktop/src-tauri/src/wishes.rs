// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! The wish history page's commands: the stored records, UIGF files in
//! (<https://uigf.org>, versions 2 to 4) and out (version 4, with Miliastra
//! Wonderland's records under `hk4e_ugc`), and auto sync's reading of the
//! game's history (`capture::wishes`).

use std::collections::HashMap;
use std::path::Path;

use base64::Engine as _;
use base64::prelude::BASE64_STANDARD;
use serde::Serialize;
use serde_json::{Value, json};
pub use storage::wish_read_at_key as read_at_key;
use storage::{RadianceMark, UgcWish, Wish};
use tauri::{AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;

use crate::capture::service::AutoSync;
use crate::capture::{ItemIds, Refresh};
use crate::snapshots::{SnapshotError, Storage};

/// The banners whose wishes are kept: novice, standard, the character
/// events (301 and 400), the weapon event and the chronicled wish.
pub const GACHA_TYPES: [u32; 6] = [100, 200, 301, 302, 400, 500];

#[tauri::command]
pub async fn wish_uids(storage: State<'_, Storage>) -> Result<Vec<u64>, SnapshotError> {
    storage.with_db(|db| db.wish_uids())
}

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "camelCase")]
pub enum WishFileError {
    NotJson,
    /// JSON, but not a UIGF file.
    NotUigf,
    /// A UIGF file of a version this does not read: before 2, or after 4.
    OldVersion(String),
    Storage(String),
    Save(String),
    /// The picked file could not be read.
    Read(String),
}

impl From<SnapshotError> for WishFileError {
    fn from(err: SnapshotError) -> Self {
        Self::Storage(format!("{err:?}"))
    }
}

/// An account in a UIGF file.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileAccount {
    pub uid: u64,
    /// Records of the banners kept, Miliastra Wonderland's included.
    pub records: usize,
}

/// What importing one account of a file came to.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Imported {
    pub uid: u64,
    pub added: usize,
    /// Records the account had already.
    pub known: usize,
    /// Records the file names no item id for.
    pub unknown_items: usize,
    /// Miliastra Wonderland's records new to the account, and those it had.
    pub ugc_added: usize,
    pub ugc_known: usize,
    /// Records of other banners, left out.
    pub other_banners: usize,
    /// Records without a readable banner, record id or time, left out.
    pub unreadable: usize,
    /// Both the file and the account had records but none in common: the
    /// history may miss the wishes between them.
    pub gap: bool,
}

/// UIGF's page, fixed here like the homepage.
const UIGF_PAGE: &str = "https://uigf.org";

/// What the player saw before confirming. JS sends game IDs as decimal strings;
/// a malformed list is rejected in full, never silently shortened.
pub struct ArchiveSelection {
    pub uid: u64,
    pub ordinary: Vec<u64>,
    pub ugc: Vec<u64>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum DeleteArchiveResult {
    Deleted,
    Changed,
    Reading,
}

fn archive_ids(ids: Vec<String>) -> Result<Vec<u64>, SnapshotError> {
    ids.into_iter()
        .map(|id| {
            id.parse()
                .map_err(|_| SnapshotError::Invalid("wish record ID".into()))
        })
        .collect()
}

#[tauri::command]
pub async fn delete_wish_archive(
    sync: State<'_, AutoSync>,
    uid: u64,
    ordinary: Vec<String>,
    ugc: Vec<String>,
) -> Result<DeleteArchiveResult, SnapshotError> {
    if uid == 0 {
        return Ok(DeleteArchiveResult::Changed);
    }
    let selection = ArchiveSelection {
        uid,
        ordinary: archive_ids(ordinary)?,
        ugc: archive_ids(ugc)?,
    };
    sync.delete_wish_archive(selection).await
}

/// The account's wishes, oldest first. Those stored without an item id get
/// one first where the game data knows the name: records read before the
/// reader filled them in, or from a file without them.
fn stored_wishes(storage: &Storage, uid: u64) -> Result<Vec<Wish>, SnapshotError> {
    storage.with_db(|db| {
        if let Some(ids) = ItemIds::built_in() {
            let filled = db.fill_item_ids(uid, |item_type, name| ids.id(item_type, name))?;
            if filled > 0 {
                tracing::info!(filled, "wish item ids filled in");
            }
        }
        db.wishes(uid)
    })
}

/// The account's wishes, oldest first, each `[id, gacha_type, item_id,
/// time, name]` with the id as text (it does not fit a JS number) and the
/// name only of those without an item id; the page looks the rest up;
/// Miliastra Wonderland's, oldest first, each `[id, op_gacha_type, item_id,
/// time, rank, item_name]` (rank 0 when not known); the wishes seen made that
/// have no record yet, oldest first, each `[gacha_type, item_id, time, place,
/// radiance]`; the ids of the records whose wish the game said had Capturing
/// Radiance, of those the user said had it, and of those the user said had
/// not; and when the history was last read from the game (Unix ms).
#[tauri::command]
pub async fn wish_records(storage: State<'_, Storage>, uid: u64) -> Result<String, SnapshotError> {
    let wishes = stored_wishes(&storage, uid)?;
    let read_at = storage
        .read_setting(&read_at_key(uid))?
        .and_then(|at| at.parse::<i64>().ok());
    let rows: Vec<Value> = wishes
        .iter()
        .map(|w| json!([w.id.to_string(), w.gacha_type, w.item_id, w.time, w.name]))
        .collect();
    let ugc: Vec<Value> = storage
        .with_db(|db| db.ugc_wishes(uid))?
        .iter()
        .map(|w| {
            let item_id = w.item_id.parse::<u32>().unwrap_or(0);
            json!([
                w.id.to_string(),
                w.op_gacha_type,
                item_id,
                w.time,
                w.rank,
                w.item_name
            ])
        })
        .collect();
    let (live, radiance) =
        storage.with_db(|db| Ok((db.live_wishes(uid)?, db.radiance_marks(uid)?)))?;
    let live: Vec<Value> = live
        .iter()
        .map(|w| json!([w.gacha_type, w.item_id, w.time, w.place, w.radiance]))
        .collect();
    let ids = |of: RadianceMark| -> Vec<String> {
        radiance
            .iter()
            .filter(|(_, mark)| *mark == of)
            .map(|(id, _)| id.to_string())
            .collect()
    };
    Ok(json!({
        "records": rows,
        "ugc": ugc,
        "live": live,
        "radiance": ids(RadianceMark::Game),
        "marked": ids(RadianceMark::Marked),
        "unmarked": ids(RadianceMark::Unmarked),
        "readAt": read_at
    })
    .to_string())
}

/// The accounts' wishes without an official record yet made from `since` on
/// (Unix ms), each `[uid, how many, when the oldest was made]`.
#[tauri::command]
pub async fn waiting_wishes(
    storage: State<'_, Storage>,
    since: i64,
) -> Result<Vec<(u64, usize, i64)>, SnapshotError> {
    storage.with_db(|db| db.waiting_wishes(since))
}

/// Sets the user's word on the account's record `id` (as text): won by
/// Capturing Radiance, not, or none (null: the counter decides). A record the
/// game marked stays. Whether the record took it.
#[tauri::command]
pub async fn mark_radiance(
    storage: State<'_, Storage>,
    uid: u64,
    id: String,
    radiant: Option<bool>,
) -> Result<bool, SnapshotError> {
    let Ok(id) = id.parse() else {
        return Ok(false);
    };
    storage.with_db(|db| db.set_radiance_mark(uid, id, radiant))
}

/// Moves the account's wishes `ids` (as text) from the character event's
/// first banner to its second: records some exports wrote as 301, which the
/// page finds by the banner data. How many moved.
#[tauri::command]
pub async fn refile_wishes(
    storage: State<'_, Storage>,
    uid: u64,
    ids: Vec<String>,
) -> Result<usize, SnapshotError> {
    let ids: Vec<u64> = ids.iter().filter_map(|id| id.parse().ok()).collect();
    let moved = storage.with_db(|db| db.move_to_second_banner(uid, &ids))?;
    if moved > 0 {
        tracing::info!(moved, "wishes moved to the second character banner");
    }
    Ok(moved)
}

/// Reads the account's wish history with its key, every page with `all`.
#[tauri::command]
pub async fn refresh_wishes(
    sync: State<'_, AutoSync>,
    uid: u64,
    all: bool,
) -> Result<Refresh, SnapshotError> {
    Ok(sync.refresh_wishes(uid, all).await)
}

/// Stops the read under way; its end comes as an event, as always.
#[tauri::command]
pub async fn cancel_wish_read(sync: State<'_, AutoSync>) -> Result<(), SnapshotError> {
    sync.cancel_wish_read();
    Ok(())
}

/// Reads the wish history with the key of a link from elsewhere; false when
/// it has none.
#[tauri::command]
pub async fn read_wish_link(sync: State<'_, AutoSync>, url: String) -> Result<bool, SnapshotError> {
    Ok(sync.read_wish_link(url).await)
}

/// The account's wish history link, to copy; `None` without one.
#[tauri::command]
pub async fn wish_link(
    sync: State<'_, AutoSync>,
    uid: u64,
) -> Result<Option<String>, SnapshotError> {
    Ok(sync.wish_link(uid).await)
}

#[tauri::command]
pub fn open_uigf() -> Result<(), SnapshotError> {
    crate::shell::open_url(UIGF_PAGE).map_err(|err| SnapshotError::OpenLink(err.to_string()))
}

/// A UIGF file the user picked: its text, to import, and its accounts, to ask which.
#[derive(Debug, Serialize)]
pub struct PickedFile {
    pub text: String,
    pub accounts: Vec<FileAccount>,
}

/// Asks for a UIGF file and reads it; `None` when the user cancels. Read
/// here rather than in the webview, where a file could fail to read without
/// a word.
#[tauri::command]
pub async fn read_wish_file(app: AppHandle) -> Result<Option<PickedFile>, WishFileError> {
    let mut dialog = app.dialog().file().add_filter("UIGF", &["json"]);
    if let Some(window) = app.get_webview_window("main") {
        dialog = dialog.set_parent(&window);
    }
    let Some(picked) = dialog.blocking_pick_file() else {
        return Ok(None);
    };
    let result = picked
        .into_path()
        .map_err(|err| WishFileError::Read(err.to_string()))
        .and_then(|path| std::fs::read(path).map_err(|err| WishFileError::Read(err.to_string())))
        .and_then(|bytes| {
            let text = String::from_utf8_lossy(&bytes);
            let text = text.strip_prefix('﻿').unwrap_or(&text).to_owned();
            let accounts = parse(&text)?
                .into_iter()
                .map(|account| FileAccount {
                    uid: account.uid,
                    records: account.wishes.len() + account.ugc.len(),
                })
                .collect();
            Ok(PickedFile { text, accounts })
        });
    match &result {
        Ok(file) => tracing::info!(accounts = file.accounts.len(), "wish file read"),
        Err(err) => tracing::warn!(?err, "wish file not read"),
    }
    result.map(Some)
}

/// Imports the accounts `uids` of a UIGF file.
#[tauri::command]
pub async fn import_wish_file(
    storage: State<'_, Storage>,
    text: String,
    uids: Vec<u64>,
) -> Result<Vec<Imported>, WishFileError> {
    let _import = storage.begin_wish_import().await;
    let mut results = Vec::new();
    for mut account in parse(&text)? {
        if !uids.contains(&account.uid) {
            continue;
        }
        if let Some(ids) = ItemIds::built_in() {
            ids.fill(&mut account.wishes);
        }
        let uid = account.uid;
        let (before, added, ugc_added) = storage.with_db(|db| {
            let before = db.wish_count(uid)?;
            let added = db.add_wishes(uid, &account.wishes)?;
            Ok((before, added, db.add_ugc_wishes(uid, &account.ugc)?))
        })?;
        let known = account.wishes.len() - added;
        results.push(Imported {
            uid,
            added,
            known,
            ugc_added,
            ugc_known: account.ugc.len() - ugc_added,
            unknown_items: account.wishes.iter().filter(|w| w.item_id == 0).count(),
            other_banners: account.other_banners,
            unreadable: account.unreadable,
            gap: before > 0 && added > 0 && known == 0,
        });
    }
    let added: usize = results.iter().map(|r| r.added).sum();
    let ugc_added: usize = results.iter().map(|r| r.ugc_added).sum();
    let other_banners: usize = results.iter().map(|r| r.other_banners).sum();
    let unreadable: usize = results.iter().map(|r| r.unreadable).sum();
    tracing::info!(
        accounts = results.len(),
        added,
        ugc_added,
        other_banners,
        unreadable,
        "wish file imported"
    );
    Ok(results)
}

/// A UIGF file written.
#[derive(Debug, Serialize)]
pub struct Exported {
    pub path: String,
    pub count: usize,
}

/// Writes the account's wishes as a UIGF v4.2 file where the user picks;
/// `None` when they cancel. `items` are the items' name and item type in
/// `lang`, and rank, by item id, which the file is written in; an item
/// without one keeps what it came with, with no rank. `ugc_ranks` are
/// Miliastra Wonderland's items' ranks, for the records stored without one.
#[tauri::command]
pub async fn export_wish_file(
    app: AppHandle,
    storage: State<'_, Storage>,
    uid: u64,
    items: HashMap<u32, (String, String, u8)>,
    ugc_ranks: HashMap<u32, u8>,
    lang: String,
    file_name: String,
) -> Result<Option<Exported>, WishFileError> {
    let wishes = stored_wishes(&storage, uid)?;
    let ugc = storage.with_db(|db| db.ugc_wishes(uid))?;
    let version = app.package_info().version.to_string();
    let ugc = with_ranks(ugc, &ugc_ranks);
    let json = to_uigf(uid, &wishes, &ugc, &items, &lang, now_ms() / 1000, &version);
    let Some(path) = save_as(&app, &file_name, ("UIGF", "json"), json.as_bytes())? else {
        return Ok(None);
    };
    tracing::info!(
        records = wishes.len(),
        ugc = ugc.len(),
        "wish file exported"
    );
    Ok(Some(Exported {
        path,
        count: wishes.len() + ugc.len(),
    }))
}

/// Writes the share image, a PNG in base64, where the user picks; its path,
/// `None` when they cancel.
#[tauri::command]
pub async fn save_share_image(
    app: AppHandle,
    png: String,
    file_name: String,
) -> Result<Option<String>, WishFileError> {
    let bytes = image_bytes(&png)?;
    let path = save_as(&app, &file_name, ("PNG", "png"), &bytes)?;
    if path.is_some() {
        tracing::info!(bytes = bytes.len(), "share image saved");
    }
    Ok(path)
}

fn image_bytes(png: &str) -> Result<Vec<u8>, WishFileError> {
    BASE64_STANDARD
        .decode(png)
        .map_err(|err| WishFileError::Save(err.to_string()))
}

/// Asks where to save and writes the file there; its path, `None` when the
/// user cancels. `kind` is the filter's name and extension.
fn save_as(
    app: &AppHandle,
    file_name: &str,
    kind: (&str, &str),
    bytes: &[u8],
) -> Result<Option<String>, WishFileError> {
    let mut dialog = app
        .dialog()
        .file()
        .set_file_name(file_name)
        .add_filter(kind.0, &[kind.1]);
    if let Some(window) = app.get_webview_window("main") {
        dialog = dialog.set_parent(&window);
    }
    let Some(picked) = dialog.blocking_save_file() else {
        return Ok(None);
    };
    let path = picked
        .into_path()
        .map_err(|err| WishFileError::Save(err.to_string()))?;
    write_file(&path, bytes)?;
    Ok(Some(path.display().to_string()))
}

fn write_file(path: &Path, bytes: &[u8]) -> Result<(), WishFileError> {
    std::fs::write(path, bytes).map_err(|err| WishFileError::Save(err.to_string()))
}

/// Shows a file in its folder.
#[tauri::command]
pub fn reveal_file(path: String) -> Result<(), SnapshotError> {
    crate::shell::reveal(std::path::Path::new(&path))
        .map_err(|err| SnapshotError::OpenFolder(err.to_string()))
}

/// One account of a file, its wishes as stored.
struct FileWishes {
    uid: u64,
    wishes: Vec<Wish>,
    ugc: Vec<UgcWish>,
    other_banners: usize,
    unreadable: usize,
}

/// Why a record was left out.
enum Skip {
    OtherBanner,
    Unreadable,
}

fn parse(text: &str) -> Result<Vec<FileWishes>, WishFileError> {
    let root: Value = serde_json::from_str(text).map_err(|_| WishFileError::NotJson)?;
    let info = root.get("info").ok_or(WishFileError::NotUigf)?;
    // Versions 2 and 3 named it `uigf_version` and had one account, its
    // records at the top.
    if let Some(old) = info.get("uigf_version") {
        let version = text_of(old).unwrap_or_default();
        if !version.starts_with("v2") && !version.starts_with("v3") {
            return Err(WishFileError::OldVersion(version));
        }
        let uid = info
            .get("uid")
            .and_then(number_of)
            .ok_or(WishFileError::NotUigf)?;
        // Version 3 names the times' UTC offset; version 2's are the server's.
        let zone = info
            .get("region_time_zone")
            .and_then(Value::as_i64)
            .unwrap_or_else(|| timezone(uid));
        return Ok(vec![account(uid, zone, root.get("list"))?]);
    }
    let version = info.get("version").and_then(text_of).unwrap_or_default();
    if !version.starts_with("v4") {
        return Err(if version.is_empty() {
            WishFileError::NotUigf
        } else {
            WishFileError::OldVersion(version)
        });
    }
    let mut accounts = Vec::new();
    for entry in entries(&root, "hk4e")? {
        let (uid, zone) = uid_and_zone(entry)?;
        accounts.push(account(uid, zone, entry.get("list"))?);
    }
    // Miliastra Wonderland's records, in accounts of their own.
    for entry in entries(&root, "hk4e_ugc")? {
        let (uid, zone) = uid_and_zone(entry)?;
        let list = entry
            .get("list")
            .and_then(Value::as_array)
            .ok_or(WishFileError::NotUigf)?;
        let index = match accounts.iter().position(|a| a.uid == uid) {
            Some(index) => index,
            None => {
                accounts.push(account(uid, zone, Some(&json!([])))?);
                accounts.len() - 1
            }
        };
        let account = &mut accounts[index];
        for value in list {
            match ugc_record(value, zone) {
                Some(wish) => account.ugc.push(wish),
                None => account.unreadable += 1,
            }
        }
    }
    Ok(accounts)
}

/// A game's accounts in a v4 file; none when the file leaves the game out.
fn entries<'a>(root: &'a Value, game: &str) -> Result<&'a [Value], WishFileError> {
    root.get(game).map_or(Ok(&[]), |accounts| {
        accounts
            .as_array()
            .map(Vec::as_slice)
            .ok_or(WishFileError::NotUigf)
    })
}

/// A v4 account's UID, and its times' UTC offset in hours.
fn uid_and_zone(entry: &Value) -> Result<(u64, i64), WishFileError> {
    let uid = entry
        .get("uid")
        .and_then(number_of)
        .ok_or(WishFileError::NotUigf)?;
    let zone = entry
        .get("timezone")
        .and_then(Value::as_i64)
        .unwrap_or_else(|| timezone(uid));
    Ok((uid, zone))
}

/// A Miliastra Wonderland record, or `None` without a field UIGF requires.
/// The game's history leaves `item_type` and `rank_type` empty: the rank is
/// then 0, not known.
pub(crate) fn ugc_record(value: &Value, timezone: i64) -> Option<UgcWish> {
    let field = |name: &str| value.get(name).and_then(text_of);
    let digits = |name: &str| {
        field(name).filter(|text| !text.is_empty() && text.bytes().all(|b| b.is_ascii_digit()))
    };
    Some(UgcWish {
        id: field("id")?.parse().ok()?,
        schedule_id: digits("schedule_id")?,
        op_gacha_type: field("op_gacha_type")?.parse().ok()?,
        item_id: digits("item_id")?,
        item_name: field("item_name")?,
        item_type: field("item_type")?,
        rank: match field("rank_type")?.as_str() {
            "" => 0,
            rank => rank.parse().ok()?,
        },
        time: parse_time(&field("time")?, timezone)?,
        // Not in UIGF; Starward writes it, as the game's history gives it.
        is_up: field("is_up").and_then(|text| match text.as_str() {
            "0" => Some(false),
            "1" => Some(true),
            _ => None,
        }),
    })
}

/// An account's records, their times at UTC+`zone` hours.
fn account(uid: u64, zone: i64, list: Option<&Value>) -> Result<FileWishes, WishFileError> {
    let list = list
        .and_then(Value::as_array)
        .ok_or(WishFileError::NotUigf)?;
    let mut account = FileWishes {
        uid,
        wishes: Vec::new(),
        ugc: Vec::new(),
        other_banners: 0,
        unreadable: 0,
    };
    for value in list {
        match record(value, zone) {
            Ok(wish) => account.wishes.push(wish),
            Err(Skip::OtherBanner) => account.other_banners += 1,
            Err(Skip::Unreadable) => account.unreadable += 1,
        }
    }
    Ok(account)
}

/// A record as stored, or why it is left out.
fn record(value: &Value, timezone: i64) -> Result<Wish, Skip> {
    let field = |name: &str| value.get(name).and_then(text_of);
    let gacha_type: u32 = field("gacha_type")
        .and_then(|text| text.parse().ok())
        .ok_or(Skip::Unreadable)?;
    if !GACHA_TYPES.contains(&gacha_type) {
        return Err(Skip::OtherBanner);
    }
    let wish = || {
        Some(Wish {
            id: field("id")?.parse().ok()?,
            gacha_type,
            item_id: field("item_id").and_then(|id| id.parse().ok()).unwrap_or(0),
            name: field("name").unwrap_or_default(),
            item_type: field("item_type").unwrap_or_default(),
            time: parse_time(&field("time")?, timezone)?,
        })
    };
    wish().ok_or(Skip::Unreadable)
}

/// A field as text: files write numbers as strings, some as numbers.
fn text_of(value: &Value) -> Option<String> {
    match value {
        Value::String(text) => Some(text.clone()),
        Value::Number(number) => Some(number.to_string()),
        _ => None,
    }
}

fn number_of(value: &Value) -> Option<u64> {
    text_of(value)?.parse().ok()
}

/// `yyyy-MM-dd HH:mm:ss` at UTC+`timezone` hours, as Unix milliseconds.
pub fn parse_time(text: &str, timezone: i64) -> Option<i64> {
    let (date, time) = text.trim().split_once(' ')?;
    let mut date = date.split('-').map(str::parse::<i64>);
    let mut time = time.split(':').map(str::parse::<i64>);
    let (y, m, d) = (date.next()?.ok()?, date.next()?.ok()?, date.next()?.ok()?);
    let (h, min, s) = (time.next()?.ok()?, time.next()?.ok()?, time.next()?.ok()?);
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) || h > 23 || min > 59 || s > 60 {
        return None;
    }
    let seconds = days_from_civil(y, m, d) * 86_400 + h * 3_600 + min * 60 + s - timezone * 3_600;
    Some(seconds * 1000)
}

/// Unix milliseconds as `yyyy-MM-dd HH:mm:ss` at UTC+`timezone` hours.
pub fn format_time(ms: i64, timezone: i64) -> String {
    let seconds = ms.div_euclid(1000) + timezone * 3_600;
    let (days, of_day) = (seconds.div_euclid(86_400), seconds.rem_euclid(86_400));
    let (y, m, d) = civil_from_days(days);
    format!(
        "{y:04}-{m:02}-{d:02} {:02}:{:02}:{:02}",
        of_day / 3_600,
        of_day % 3_600 / 60,
        of_day % 60
    )
}

// Howard Hinnant's days_from_civil and civil_from_days.
fn days_from_civil(y: i64, m: i64, d: i64) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let doy = (153 * (m + if m > 2 { -3 } else { 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn civil_from_days(days: i64) -> (i64, i64, i64) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    (yoe + era * 400 + i64::from(m <= 2), m, d)
}

/// The UTC offset of an account's server, by its UID: America UTC-5, Europe
/// UTC+1, the rest UTC+8 (UIGF's table).
pub fn timezone(uid: u64) -> i64 {
    // The leading digit of a nine-digit UID, or the two of a ten-digit one.
    match uid / 100_000_000 {
        6 | 16 => -5,
        7 | 17 => 1,
        _ => 8,
    }
}

/// `wishes` with the ranks the game's history left out filled in from
/// `ranks`, by item id; those it does not know keep none.
fn with_ranks(mut wishes: Vec<UgcWish>, ranks: &HashMap<u32, u8>) -> Vec<UgcWish> {
    for wish in wishes.iter_mut().filter(|wish| wish.rank == 0) {
        if let Some(&rank) = wish.item_id.parse().ok().and_then(|id| ranks.get(&id)) {
            wish.rank = rank;
        }
    }
    wishes
}

/// The account's wishes as UIGF v4.2 JSON, named as `items` has them, in
/// `lang`; Miliastra Wonderland's as they came.
fn to_uigf(
    uid: u64,
    wishes: &[Wish],
    ugc: &[UgcWish],
    items: &HashMap<u32, (String, String, u8)>,
    lang: &str,
    exported_at: i64,
    version: &str,
) -> String {
    let timezone = timezone(uid);
    let list: Vec<Value> = wishes
        .iter()
        .map(|w| {
            let gacha_type = w.gacha_type.to_string();
            let mut record = json!({
                "uigf_gacha_type": if w.gacha_type == 400 { "301" } else { &gacha_type },
                "gacha_type": gacha_type,
                "item_id": if w.item_id == 0 { String::new() } else { w.item_id.to_string() },
                "count": "1",
                "time": format_time(w.time, timezone),
                "id": w.id.to_string(),
            });
            // UIGF requires none of these; an item the data does not know
            // has only what its source gave.
            let known = items.get(&w.item_id);
            let name = known.map_or(w.name.as_str(), |(name, _, _)| name);
            let item_type = known.map_or(w.item_type.as_str(), |(_, kind, _)| kind);
            for (key, value) in [("name", name), ("item_type", item_type)] {
                if !value.is_empty() {
                    record[key] = json!(value);
                }
            }
            if let Some((_, _, rank)) = known {
                record["rank_type"] = json!(rank.to_string());
            }
            record
        })
        .collect();
    let mut file = json!({
        "info": {
            "export_timestamp": exported_at,
            "export_app": "Moongazer",
            "export_app_version": version,
            "version": "v4.2",
        },
        "hk4e": [{
            "uid": uid.to_string(),
            "timezone": timezone,
            "lang": lang,
            "list": list,
        }],
    });
    if !ugc.is_empty() {
        // No `lang`: the names are in whichever language each source wrote.
        let list: Vec<Value> = ugc
            .iter()
            .map(|w| {
                let mut record = json!({
                    "id": w.id.to_string(),
                    "schedule_id": w.schedule_id,
                    "item_type": w.item_type,
                    "item_id": w.item_id,
                    "item_name": w.item_name,
                    // Empty, as the game's history gives it, when not known.
                    "rank_type": if w.rank == 0 { String::new() } else { w.rank.to_string() },
                    "time": format_time(w.time, timezone),
                    "op_gacha_type": w.op_gacha_type.to_string(),
                });
                // Beyond UIGF, written as the game's history and Starward write it.
                if let Some(up) = w.is_up {
                    record["is_up"] = json!(if up { "1" } else { "0" });
                }
                record
            })
            .collect();
        file["hk4e_ugc"] = json!([{ "uid": uid.to_string(), "timezone": timezone, "list": list }]);
    }
    file.to_string()
}

pub fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |elapsed| {
            i64::try_from(elapsed.as_millis()).unwrap_or(i64::MAX)
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    const FILE: &str = r#"{
        "info": { "export_timestamp": 1, "export_app": "Test", "export_app_version": "1", "version": "v4.1" },
        "hk4e": [
            { "uid": "100000001", "timezone": 8, "lang": "zh-cn", "list": [
                { "uigf_gacha_type": "301", "gacha_type": "400", "item_id": "10000002", "count": "1",
                  "time": "2026-01-02 03:04:05", "name": "Test Character", "item_type": "Character",
                  "rank_type": "5", "id": "1700000000000000001" },
                { "uigf_gacha_type": "200", "gacha_type": "200", "item_id": "", "count": "1",
                  "time": "2026-01-02 03:04:06", "name": "Test Weapon", "item_type": "Weapon",
                  "rank_type": 3, "id": 1700000000000000002 },
                { "uigf_gacha_type": "1000", "gacha_type": "1000", "item_id": "1", "count": "1",
                  "time": "2026-01-02 03:04:07", "name": "x", "item_type": "x",
                  "rank_type": "3", "id": "1700000000000000003" }
            ] },
            { "uid": 200000002, "list": [] }
        ]
    }"#;

    #[test]
    fn a_v4_file_reads_every_account_and_skips_other_banners() {
        let accounts = parse(FILE).unwrap();
        assert_eq!(accounts.len(), 2);
        let first = &accounts[0];
        assert_eq!(first.uid, 100_000_001);
        assert_eq!(first.wishes.len(), 2);
        assert_eq!(first.other_banners, 1);
        assert_eq!(first.wishes[0].id, 1_700_000_000_000_000_001);
        assert_eq!(first.wishes[0].gacha_type, 400);
        assert_eq!(first.wishes[1].item_id, 0);
        assert_eq!(first.wishes[1].name, "Test Weapon");
        assert_eq!(accounts[1].uid, 200_000_002);
    }

    #[test]
    fn a_v4_account_without_a_timezone_is_in_its_servers_and_bad_records_are_counted() {
        let file = r#"{
            "info": { "version": "v4.2" },
            "hk4e": [ { "uid": "600000001", "list": [
                { "uigf_gacha_type": "200", "gacha_type": "200", "item_id": "11301",
                  "time": "2026-01-02 03:04:05", "id": "1700000000000000001" },
                { "uigf_gacha_type": "200", "gacha_type": "200", "item_id": "11301",
                  "id": "1700000000000000002" },
                { "uigf_gacha_type": "200", "item_id": "11301",
                  "time": "2026-01-02 03:04:05", "id": "1700000000000000003" },
                { "gacha_type": "1000", "id": "x" }
            ] } ]
        }"#;
        let account = &parse(file).unwrap()[0];
        assert_eq!((account.other_banners, account.unreadable), (1, 2));
        let time = parse_time("2026-01-02 03:04:05", -5).unwrap();
        assert_eq!(account.wishes[0].time, time);
    }

    #[test]
    fn a_record_with_the_required_fields_alone_is_read() {
        // Snap Hutao writes no name, item type or rank.
        let file = r#"{
            "info": { "version": "v4.1" },
            "hk4e": [ { "uid": "100000001", "timezone": 0, "list": [
                { "uigf_gacha_type": "200", "gacha_type": "200", "item_id": "11301",
                  "time": "2026-01-02 03:04:05", "id": "1700000000000000001" }
            ] } ]
        }"#;
        let account = &parse(file).unwrap()[0];
        assert_eq!((account.other_banners, account.unreadable), (0, 0));
        let wish = &account.wishes[0];
        assert_eq!(wish.item_id, 11_301);
        assert_eq!(wish.time, parse_time("2026-01-02 03:04:05", 0).unwrap());
    }

    #[test]
    fn older_and_other_files_are_told_apart() {
        assert!(matches!(parse("not json"), Err(WishFileError::NotJson)));
        assert!(matches!(parse("{}"), Err(WishFileError::NotUigf)));
        let v1 = r#"{ "info": { "uid": "1", "uigf_version": "v1.0" }, "list": [] }"#;
        assert!(matches!(parse(v1), Err(WishFileError::OldVersion(v)) if v == "v1.0"));
        let no_uid = r#"{ "info": { "uigf_version": "v2.2" }, "list": [] }"#;
        assert!(matches!(parse(no_uid), Err(WishFileError::NotUigf)));
    }

    #[test]
    fn a_v2_file_is_one_account_in_its_servers_time() {
        // A Chinese tool's file: names and item types in Chinese, no item ids.
        let v2 = r#"{
            "info": { "uid": "100000001", "lang": "zh-cn", "export_timestamp": 1,
                      "export_app": "Test", "export_app_version": "1", "uigf_version": "v2.2" },
            "list": [
                { "gacha_type": "301", "item_id": "", "count": "1", "time": "2021-01-02 03:04:05",
                  "name": "Test Hero", "item_type": "\u89d2\u8272", "rank_type": "5",
                  "id": "1610000000000000001", "uigf_gacha_type": "301" },
                { "gacha_type": "1000", "time": "2021-01-02 03:04:06", "name": "x",
                  "item_type": "x", "rank_type": "3", "id": "1610000000000000002" }
            ]
        }"#;
        let accounts = parse(v2).unwrap();
        assert_eq!(accounts.len(), 1);
        let account = &accounts[0];
        assert_eq!(account.uid, 100_000_001);
        assert_eq!(account.other_banners, 1);
        let wish = &account.wishes[0];
        assert_eq!(wish.time, parse_time("2021-01-02 03:04:05", 8).unwrap());
        assert_eq!(wish.item_id, 0);
        assert_eq!(wish.item_type, "\u{89d2}\u{8272}");
    }

    #[test]
    fn a_v3_file_reads_its_times_at_the_offset_it_names() {
        let v3 = r#"{
            "info": { "uid": 600000001, "uigf_version": "v3.0", "region_time_zone": 8 },
            "list": [
                { "gacha_type": "200", "time": "2023-01-02 03:04:05", "name": "Test Blade",
                  "item_type": "Weapon", "rank_type": "3", "id": "1670000000000000001" }
            ]
        }"#;
        let wish = &parse(v3).unwrap()[0].wishes[0];
        assert_eq!(wish.time, parse_time("2023-01-02 03:04:05", 8).unwrap());
    }

    #[test]
    fn times_convert_both_ways_in_the_servers_zone() {
        let ms = parse_time("2026-01-02 03:04:05", 8).unwrap();
        assert_eq!(ms, 1_767_294_245_000);
        assert_eq!(format_time(ms, 8), "2026-01-02 03:04:05");
        assert_eq!(format_time(ms, -5), "2026-01-01 14:04:05");
        assert_eq!(parse_time("2026-13-02 03:04:05", 8), None);
        assert_eq!(parse_time("2026-01-02", 8), None);
    }

    #[test]
    fn a_uid_names_its_servers_zone() {
        assert_eq!(timezone(123_456_789), 8);
        assert_eq!(timezone(612_345_678), -5);
        assert_eq!(timezone(712_345_678), 1);
        assert_eq!(timezone(1_812_345_678), 8);
        assert_eq!(timezone(1_612_345_678), -5);
        assert_eq!(timezone(1_712_345_678), 1);
    }

    #[test]
    fn an_export_reads_back_as_the_same_wishes_with_the_names_given() {
        let wishes = &parse(FILE).unwrap()[0].wishes;
        let items = HashMap::from([(10_000_002, ("Renamed".to_owned(), "Kind".to_owned(), 5))]);
        let json = to_uigf(100_000_001, wishes, &[], &items, "zh-cn", 1, "0.0.0");
        let back = parse(&json).unwrap();
        assert_eq!(back.len(), 1);
        let mut expected = wishes.clone();
        expected[0].name = "Renamed".to_owned();
        expected[0].item_type = "Kind".to_owned();
        assert_eq!(back[0].wishes, expected);
        let value: Value = serde_json::from_str(&json).unwrap();
        let first = &value["hk4e"][0]["list"][0];
        assert_eq!(first["uigf_gacha_type"], "301");
        assert_eq!(first["rank_type"], "5");
        let second = &value["hk4e"][0]["list"][1];
        assert_eq!(second["item_id"], "");
        assert_eq!(second["name"], "Test Weapon");
        assert!(second.get("rank_type").is_none());
        assert!(value.get("hk4e_ugc").is_none());
    }

    const UGC_FILE: &str = r#"{
        "info": { "version": "v4.2" },
        "hk4e": [ { "uid": "100000001", "timezone": 8, "list": [
            { "uigf_gacha_type": "200", "gacha_type": "200", "item_id": "11301",
              "time": "2026-01-02 03:04:05", "id": "1700000000000000001" }
        ] } ],
        "hk4e_ugc": [
            { "uid": "100000001", "timezone": 8, "list": [
                { "id": "1700000000000000009", "schedule_id": "1001", "item_type": "Test Kind",
                  "item_id": "260001", "item_name": "Test Outfit", "rank_type": "4",
                  "time": "2026-01-02 03:04:06", "op_gacha_type": "1000", "is_up": "0" },
                { "id": "1700000000000000010", "schedule_id": "1001", "item_type": "Test Kind",
                  "item_name": "Test Outfit", "rank_type": "4",
                  "time": "2026-01-02 03:04:07", "op_gacha_type": "1000" }
            ] },
            { "uid": 200000002, "timezone": 8, "list": [
                { "id": "1700000000000000011", "schedule_id": "1002", "item_type": "Test Kind",
                  "item_id": "260002", "item_name": "Test Hat", "rank_type": "5",
                  "time": "2026-01-02 03:04:08", "op_gacha_type": "20011" }
            ] }
        ]
    }"#;

    #[test]
    fn miliastra_records_are_read_into_their_accounts() {
        let accounts = parse(UGC_FILE).unwrap();
        assert_eq!(accounts.len(), 2);
        let first = &accounts[0];
        assert_eq!(
            (first.wishes.len(), first.ugc.len(), first.unreadable),
            (1, 1, 1)
        );
        let wish = &first.ugc[0];
        assert_eq!(wish.id, 1_700_000_000_000_000_009);
        assert_eq!((wish.op_gacha_type, wish.rank), (1000, 4));
        assert_eq!(wish.item_id, "260001");
        assert_eq!(wish.time, parse_time("2026-01-02 03:04:06", 8).unwrap());
        assert_eq!(wish.is_up, Some(false));
        assert_eq!(accounts[1].ugc[0].is_up, None);
        let second = &accounts[1];
        assert_eq!(
            (second.uid, second.wishes.len(), second.ugc.len()),
            (200_000_002, 0, 1)
        );
    }

    #[test]
    fn a_miliastra_record_from_the_game_has_no_rank_yet() {
        let record = serde_json::json!({
            "id": "1700000000000000012", "schedule_id": "61", "item_type": "",
            "item_id": "270011", "item_name": "Test Item", "rank_type": "",
            "time": "2026-01-02 03:04:09", "op_gacha_type": "1000", "is_up": "0",
            "region": "cn_gf01", "uid": "100000001",
        });
        let wish = ugc_record(&record, 8).unwrap();
        assert_eq!((wish.rank, wish.item_type.as_str()), (0, ""));
        let mut unranked = record;
        unranked["rank_type"] = "four".into();
        assert!(ugc_record(&unranked, 8).is_none());
    }

    #[test]
    fn miliastra_records_export_under_their_own_key_and_read_back() {
        let first = parse(UGC_FILE).unwrap().remove(0);
        let json = to_uigf(
            1,
            &first.wishes,
            &first.ugc,
            &HashMap::new(),
            "zh-cn",
            1,
            "0.0.0",
        );
        let value: Value = serde_json::from_str(&json).unwrap();
        let record = &value["hk4e_ugc"][0]["list"][0];
        assert_eq!(record["schedule_id"], "1001");
        assert_eq!(record["op_gacha_type"], "1000");
        assert_eq!(record["rank_type"], "4");
        assert_eq!(record["time"], "2026-01-02 03:04:06");
        assert_eq!(record["is_up"], "0");
        let back = parse(&json).unwrap();
        assert_eq!(back[0].ugc, first.ugc);
        assert_eq!(back[0].wishes, first.wishes);
    }

    #[test]
    fn an_export_fills_in_the_ranks_the_game_left_out() {
        let mut unranked = parse(UGC_FILE).unwrap().remove(0).ugc;
        unranked[0].rank = 0;
        unranked.push(UgcWish {
            id: 1,
            item_id: "279999".to_owned(),
            rank: 0,
            ..unranked[0].clone()
        });
        let ranked = with_ranks(unranked, &HashMap::from([(260_001, 3)]));
        assert_eq!((ranked[0].rank, ranked[1].rank), (3, 0));
        let json = to_uigf(1, &[], &ranked, &HashMap::new(), "zh-cn", 1, "0.0.0");
        let value: Value = serde_json::from_str(&json).unwrap();
        assert_eq!(value["hk4e_ugc"][0]["list"][0]["rank_type"], "3");
        assert_eq!(value["hk4e_ugc"][0]["list"][1]["rank_type"], "");
    }

    #[test]
    fn a_share_image_is_decoded_and_written_and_a_failure_is_a_save_error() {
        assert_eq!(image_bytes("iVBORw==").unwrap(), b"\x89PNG");
        assert!(matches!(
            image_bytes("not base64"),
            Err(WishFileError::Save(_))
        ));

        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("share.png");
        write_file(&path, b"\x89PNG").unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), b"\x89PNG");
        assert!(matches!(
            write_file(&dir.path().join("missing").join("share.png"), b""),
            Err(WishFileError::Save(_))
        ));
    }
}
