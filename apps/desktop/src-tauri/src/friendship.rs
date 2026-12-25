// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! The friendship of the characters below level 10 in the exports an account
//! still keeps, for the characters page to tell how soon each reaches 10.

use std::collections::HashMap;
use std::time::Instant;

use serde::{Deserialize, Serialize};
use tauri::State;

use crate::snapshots::{SnapshotError, Storage};

const MAX_FRIENDSHIP: u64 = 10;

/// One kept export's friendship below 10: level and EXP into it, by character key.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FriendshipRow {
    id: i64,
    taken_at: i64,
    characters: HashMap<String, [u64; 2]>,
}

/// Only Leyline's character extras are read; serde skips the rest of the export.
#[derive(Deserialize)]
struct Extras {
    #[serde(default)]
    gi_characters: HashMap<String, serde_json::Value>,
}

/// The characters below 10 that have both a level and its EXP; `None` when the export does
/// not parse.
fn below_max(raw: &[u8]) -> Option<HashMap<String, [u64; 2]>> {
    let extras: Extras = serde_json::from_slice(raw).ok()?;
    Some(
        extras
            .gi_characters
            .into_iter()
            .filter_map(|(key, entry)| {
                let level = entry.get("friendship")?.as_u64()?;
                let exp = entry.get("friendshipExp")?.as_u64()?;
                (level < MAX_FRIENDSHIP).then_some((key, [level, exp]))
            })
            .collect(),
    )
}

/// The friendship below 10 in the kept exports of the snapshots `ids` (the account's), oldest
/// first. Exports that do not parse, or have no character below 10, are left out. Parsed here,
/// as the material history is: the page would otherwise load every export whole.
#[tauri::command]
pub async fn friendship_history(
    storage: State<'_, Storage>,
    ids: Vec<i64>,
) -> Result<Vec<FriendshipRow>, SnapshotError> {
    // Read under the lock, parsed outside it: auto sync writes meanwhile.
    let kept = storage.with_db(|db| db.kept_exports(&ids))?;
    tauri::async_runtime::spawn_blocking(move || {
        let started = Instant::now();
        let exports = kept.len();
        let history: Vec<FriendshipRow> = kept
            .iter()
            .filter_map(|export| {
                let characters = below_max(&export.inflate().ok()?)?;
                (!characters.is_empty()).then_some(FriendshipRow {
                    id: export.id,
                    taken_at: export.taken_at,
                    characters,
                })
            })
            .collect();
        tracing::info!(
            exports,
            read = history.len(),
            ms = started.elapsed().as_millis(),
            "friendship history read"
        );
        history
    })
    .await
    .map_err(|err| SnapshotError::Storage(err.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_only_characters_below_ten_with_their_exp() {
        let raw = br#"{"format":"FAKE","gi_characters":{
            "FakeA":{"friendship":7,"friendshipExp":120},
            "FakeB":{"friendship":10,"friendshipExp":0},
            "FakeC":{"friendship":4},
            "FakeD":{"obtainedAt":1}
        }}"#;
        let found = below_max(raw).expect("parses");
        assert_eq!(found.len(), 1);
        assert_eq!(found.get("FakeA"), Some(&[7, 120]));
    }

    #[test]
    fn an_export_without_extras_has_none() {
        assert_eq!(below_max(br#"{"characters":[]}"#).map(|c| c.len()), Some(0));
        assert!(below_max(b"not json").is_none());
    }
}
