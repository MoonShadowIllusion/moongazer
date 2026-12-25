// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Each account's wish history, kept for good: the game's history only goes
//! back about six months. Records come from UIGF files and from the game's
//! wish history API, and are told apart by their id, which the game gives.
//! Some tools write made-up ids, so a record whose id is new but whose
//! banner, item and time match a stored one is taken as that record.

use std::collections::HashSet;

use anyhow::Result;
use rusqlite::{Transaction, TransactionBehavior, params};

use super::{Db, live_wishes};

pub(super) fn create_wishes(tx: &Transaction<'_>) -> Result<()> {
    tx.execute_batch(
        "
        CREATE TABLE wishes (
            uid INTEGER NOT NULL,
            id INTEGER NOT NULL,
            -- The game's banner type: 100, 200, 301, 302, 400 or 500.
            gacha_type INTEGER NOT NULL,
            -- 0 when the source gave none.
            item_id INTEGER NOT NULL,
            -- As the source wrote them, in its language.
            name TEXT NOT NULL,
            item_type TEXT NOT NULL,
            rank INTEGER NOT NULL,
            -- Unix milliseconds.
            time INTEGER NOT NULL,
            PRIMARY KEY (uid, id)
        ) WITHOUT ROWID;
        ",
    )?;
    Ok(())
}

/// Keeps only what UIGF requires of a record and what the game data cannot
/// give: the item's rank, and its name and type when it has an id, are
/// looked up by the item id where shown. A record without an id keeps its
/// name and type to find the id by later, with newer game data.
pub(super) fn drop_wish_details(tx: &Transaction<'_>) -> Result<()> {
    tx.execute_batch(
        "
        ALTER TABLE wishes DROP COLUMN rank;
        UPDATE wishes SET name = '', item_type = '' WHERE item_id != 0;
        ",
    )?;
    Ok(())
}

/// Miliastra Wonderland's wishes (UIGF's `hk4e_ugc`). The game data has
/// none of its items, so a record keeps every field UIGF requires as the
/// source gave it.
pub(super) fn create_ugc_wishes(tx: &Transaction<'_>) -> Result<()> {
    tx.execute_batch(
        "
        CREATE TABLE ugc_wishes (
            uid INTEGER NOT NULL,
            id INTEGER NOT NULL,
            schedule_id TEXT NOT NULL,
            -- The banner type: 1000, 2000, 20011, 20012, 20021 or 20022.
            op_gacha_type INTEGER NOT NULL,
            item_id TEXT NOT NULL,
            -- As the source wrote them, in its language.
            item_name TEXT NOT NULL,
            item_type TEXT NOT NULL,
            rank INTEGER NOT NULL,
            -- Unix milliseconds.
            time INTEGER NOT NULL,
            -- Whether it was the banner's featured item, as the game's
            -- history gives it; NULL when the source (a UIGF file) did not.
            is_up INTEGER,
            PRIMARY KEY (uid, id)
        ) WITHOUT ROWID;
        ",
    )?;
    Ok(())
}

/// One wish of Miliastra Wonderland.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct UgcWish {
    pub id: u64,
    pub schedule_id: String,
    pub op_gacha_type: u32,
    pub item_id: String,
    pub item_name: String,
    pub item_type: String,
    pub rank: u8,
    pub time: i64,
    /// Whether it was the featured item; `None` when the source did not say.
    pub is_up: Option<bool>,
}

/// One wish.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Wish {
    pub id: u64,
    pub gacha_type: u32,
    /// 0 when the source gave none.
    pub item_id: u32,
    /// Kept only without an item id.
    pub name: String,
    pub item_type: String,
    pub time: i64,
}

/// Last successful read from the game, shared by this UID's two wish histories.
pub fn wish_read_at_key(uid: u64) -> String {
    format!("wishes.readAt:{uid}")
}

/// Whether `expected` holds exactly the ids `sql` gives, which must be in
/// ascending order. `expected` may be in any: the page lists records by time,
/// which isn't always the order of their ids. A repeated id never matches.
/// IDs stay native integers in storage and decimal strings at the JS boundary.
fn ids_match(tx: &Transaction<'_>, sql: &str, uid: u64, expected: &[u64]) -> Result<bool> {
    let stored = tx
        .prepare(sql)?
        .query_map([uid], |row| row.get(0))?
        .collect::<rusqlite::Result<Vec<u64>>>()?;
    let mut expected = expected.to_vec();
    expected.sort_unstable();
    Ok(stored == expected)
}

impl Db {
    /// Removes just the explicitly confirmed records of one local archive.
    /// A replaced or newly imported row invalidates the whole confirmation,
    /// even when the total count didn't change. No key or account wildcards.
    /// The wishes still without an official record go along.
    pub fn delete_wish_archive(&mut self, uid: u64, wishes: &[u64], ugc: &[u64]) -> Result<bool> {
        if uid == 0 {
            return Ok(false);
        }
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        if !ids_match(
            &tx,
            "SELECT id FROM wishes WHERE uid = ?1 ORDER BY id",
            uid,
            wishes,
        )? || !ids_match(
            &tx,
            "SELECT id FROM ugc_wishes WHERE uid = ?1 ORDER BY id",
            uid,
            ugc,
        )? {
            return Ok(false);
        }
        if tx.execute("DELETE FROM wishes WHERE uid = ?1", [uid])? != wishes.len()
            || tx.execute("DELETE FROM ugc_wishes WHERE uid = ?1", [uid])? != ugc.len()
        {
            return Ok(false);
        }
        let live = tx.execute("DELETE FROM live_wishes WHERE uid = ?1", [uid])?;
        if wishes.is_empty() && ugc.is_empty() && live == 0 {
            return Ok(false);
        }
        tx.execute(
            "DELETE FROM settings WHERE key = ?1",
            [wish_read_at_key(uid)],
        )?;
        tx.commit()?;
        Ok(true)
    }

    /// The account's wishes, oldest first.
    pub fn wishes(&self, uid: u64) -> Result<Vec<Wish>> {
        let mut statement = self.conn.prepare(
            "SELECT id, gacha_type, item_id, name, item_type, time
             FROM wishes WHERE uid = ?1 ORDER BY time, id",
        )?;
        let rows = statement.query_map([uid], |row| {
            Ok(Wish {
                id: row.get(0)?,
                gacha_type: row.get(1)?,
                item_id: row.get(2)?,
                name: row.get(3)?,
                item_type: row.get(4)?,
                time: row.get(5)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    /// Adds the wishes not stored yet, in one transaction; how many were new.
    /// The name and type of those with an item id are not kept.
    pub fn add_wishes(&mut self, uid: u64, wishes: &[Wish]) -> Result<usize> {
        let tx = self.conn.transaction()?;
        let added = insert_wishes(&tx, uid, wishes, false)?;
        tx.commit()?;
        Ok(added)
    }

    /// As `add_wishes`, for records read from the game: a stored record they
    /// match by banner, item and time takes their id and banner type.
    pub fn add_read_wishes(&mut self, uid: u64, wishes: &[Wish]) -> Result<usize> {
        let tx = self.conn.transaction()?;
        let added = insert_wishes(&tx, uid, wishes, true)?;
        tx.commit()?;
        Ok(added)
    }

    /// The account's Miliastra Wonderland wishes, oldest first.
    pub fn ugc_wishes(&self, uid: u64) -> Result<Vec<UgcWish>> {
        let mut statement = self.conn.prepare(
            "SELECT id, schedule_id, op_gacha_type, item_id, item_name, item_type, rank, time, is_up
             FROM ugc_wishes WHERE uid = ?1 ORDER BY id",
        )?;
        let rows = statement.query_map([uid], |row| {
            Ok(UgcWish {
                id: row.get(0)?,
                schedule_id: row.get(1)?,
                op_gacha_type: row.get(2)?,
                item_id: row.get(3)?,
                item_name: row.get(4)?,
                item_type: row.get(5)?,
                rank: row.get(6)?,
                time: row.get(7)?,
                is_up: row.get(8)?,
            })
        })?;
        Ok(rows.collect::<rusqlite::Result<_>>()?)
    }

    /// Adds the Miliastra Wonderland wishes not stored yet, in one
    /// transaction; how many were new.
    pub fn add_ugc_wishes(&mut self, uid: u64, wishes: &[UgcWish]) -> Result<usize> {
        let tx = self.conn.transaction()?;
        let mut added = 0;
        {
            let mut insert = tx.prepare(
                "INSERT INTO ugc_wishes
                 (uid, id, schedule_id, op_gacha_type, item_id, item_name, item_type, rank, time,
                  is_up)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
                 ON CONFLICT (uid, id) DO NOTHING",
            )?;
            for w in wishes {
                added += insert.execute(params![
                    uid,
                    w.id,
                    w.schedule_id,
                    w.op_gacha_type,
                    w.item_id,
                    w.item_name,
                    w.item_type,
                    w.rank,
                    w.time,
                    w.is_up
                ])?;
            }
        }
        tx.commit()?;
        Ok(added)
    }

    /// Accounts with wish records of either kind, including accounts without
    /// a game snapshot.
    pub fn wish_uids(&self) -> Result<Vec<u64>> {
        let mut statement = self
            .conn
            .prepare("SELECT uid FROM wishes UNION SELECT uid FROM ugc_wishes ORDER BY uid")?;
        Ok(statement
            .query_map([], |row| row.get(0))?
            .collect::<rusqlite::Result<_>>()?)
    }

    /// Whether the account has the wish `id` already.
    pub fn has_wish(&self, uid: u64, id: u64) -> Result<bool> {
        Ok(self.conn.query_row(
            "SELECT EXISTS (SELECT 1 FROM wishes WHERE uid = ?1 AND id = ?2)",
            params![uid, id],
            |row| row.get(0),
        )?)
    }

    /// Whether the account has the Miliastra Wonderland record `id`.
    pub fn has_ugc_wish(&self, uid: u64, id: u64) -> Result<bool> {
        Ok(self.conn.query_row(
            "SELECT EXISTS (SELECT 1 FROM ugc_wishes WHERE uid = ?1 AND id = ?2)",
            params![uid, id],
            |row| row.get(0),
        )?)
    }

    /// How many wishes the account has.
    pub fn wish_count(&self, uid: u64) -> Result<usize> {
        Ok(self
            .conn
            .query_row("SELECT COUNT(*) FROM wishes WHERE uid = ?1", [uid], |row| {
                row.get(0)
            })?)
    }

    /// Fills in the item id of the account's wishes stored without one,
    /// where `id_of(item_type, name)` knows the item, and drops their name
    /// and type, in one transaction; how many it filled.
    pub fn fill_item_ids(
        &mut self,
        uid: u64,
        id_of: impl Fn(&str, &str) -> Option<u32>,
    ) -> Result<usize> {
        let tx = self.conn.transaction()?;
        let mut filled = 0;
        {
            let without: Vec<(u64, String, String)> = tx
                .prepare("SELECT id, item_type, name FROM wishes WHERE uid = ?1 AND item_id = 0")?
                .query_map([uid], |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)))?
                .collect::<rusqlite::Result<_>>()?;
            let mut update =
                tx.prepare(
                "UPDATE wishes SET item_id = ?3, name = '', item_type = '' WHERE uid = ?1 AND id = ?2",
            )?;
            for (id, item_type, name) in without {
                if let Some(item_id) = id_of(&item_type, &name) {
                    filled += update.execute(params![uid, id, item_id])?;
                }
            }
        }
        tx.commit()?;
        Ok(filled)
    }

    /// Moves the account's wishes `ids` stored on the character event's first
    /// banner (301) to its second (400), in one transaction; how many moved.
    pub fn move_to_second_banner(&mut self, uid: u64, ids: &[u64]) -> Result<usize> {
        let tx = self.conn.transaction()?;
        let mut moved = 0;
        {
            let mut update = tx.prepare(
                "UPDATE wishes SET gacha_type = 400 WHERE uid = ?1 AND id = ?2 AND gacha_type = 301",
            )?;
            for id in ids {
                moved += update.execute(params![uid, id])?;
            }
        }
        tx.commit()?;
        Ok(moved)
    }
}

/// Adds `wishes` whose id is not stored. One whose id is new but whose banner
/// (the character event's two counted as one), item and time match a stored
/// record with an id not in `wishes` is taken as that record, one for one;
/// with `adopt`, the stored record takes its id and banner type. The wishes
/// seen made that the records now cover are dropped.
fn insert_wishes(tx: &Transaction<'_>, uid: u64, wishes: &[Wish], adopt: bool) -> Result<usize> {
    let mut insert = tx.prepare(
        "INSERT INTO wishes (uid, id, gacha_type, item_id, name, item_type, time)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
         ON CONFLICT (uid, id) DO NOTHING",
    )?;
    let mut stored =
        tx.prepare("SELECT EXISTS (SELECT 1 FROM wishes WHERE uid = ?1 AND id = ?2)")?;
    let mut twins = tx.prepare(
        "SELECT id FROM wishes
         WHERE uid = ?1 AND item_id = ?2 AND time = ?3
           AND (gacha_type = ?4 OR (?4 IN (301, 400) AND gacha_type IN (301, 400)))
         ORDER BY id",
    )?;
    let mut take_over =
        tx.prepare("UPDATE wishes SET id = ?3, gacha_type = ?4 WHERE uid = ?1 AND id = ?2")?;
    let incoming: HashSet<u64> = wishes.iter().map(|wish| wish.id).collect();
    let mut matched = HashSet::new();
    let mut added = 0;
    for wish in wishes {
        if stored.query_row(params![uid, wish.id], |row| row.get::<_, bool>(0))? {
            continue;
        }
        if wish.item_id != 0 {
            let twin = twins
                .query_map(
                    params![uid, wish.item_id, wish.time, wish.gacha_type],
                    |row| row.get::<_, u64>(0),
                )?
                .collect::<rusqlite::Result<Vec<_>>>()?
                .into_iter()
                .find(|id| !incoming.contains(id) && !matched.contains(id));
            if let Some(twin) = twin {
                if adopt {
                    take_over.execute(params![uid, twin, wish.id, wish.gacha_type])?;
                    matched.insert(wish.id);
                } else {
                    matched.insert(twin);
                }
                continue;
            }
        }
        let named = wish.item_id == 0;
        added += insert.execute(params![
            uid,
            wish.id,
            wish.gacha_type,
            wish.item_id,
            if named { wish.name.as_str() } else { "" },
            if named { wish.item_type.as_str() } else { "" },
            wish.time
        ])?;
    }
    live_wishes::drop_recorded(tx, uid)?;
    Ok(added)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wish(id: u64, gacha_type: u32) -> Wish {
        Wish {
            id,
            gacha_type,
            item_id: 11_301,
            name: String::new(),
            item_type: String::new(),
            time: 1_000 + i64::try_from(id).unwrap_or(0),
        }
    }

    #[test]
    fn wishes_are_added_once_and_read_back_oldest_first() {
        let mut db = Db::open_in_memory().unwrap();
        assert_eq!(db.add_wishes(1, &[wish(3, 301), wish(1, 200)]).unwrap(), 2);
        assert_eq!(db.add_wishes(1, &[wish(1, 200), wish(2, 302)]).unwrap(), 1);
        let ids: Vec<u64> = db.wishes(1).unwrap().iter().map(|w| w.id).collect();
        assert_eq!(ids, [1, 2, 3]);
        assert_eq!(db.wishes(1).unwrap()[0], wish(1, 200));
        assert!(db.has_wish(1, 2).unwrap());
        assert!(!db.has_wish(2, 2).unwrap());
        assert_eq!(db.wish_count(1).unwrap(), 3);
    }

    fn pulled(id: u64, gacha_type: u32, item_id: u32, time: i64) -> Wish {
        Wish {
            id,
            gacha_type,
            item_id,
            name: String::new(),
            item_type: String::new(),
            time,
        }
    }

    #[test]
    fn a_read_record_takes_over_an_imported_one_with_a_made_up_id() {
        let mut db = Db::open_in_memory().unwrap();
        // A file with made-up ids, the character event's second banner written as the first.
        let file = [
            pulled(900_001, 301, 10_000_089, 5_000),
            pulled(900_002, 200, 11_301, 6_000),
            pulled(900_003, 200, 11_301, 6_000),
        ];
        assert_eq!(db.add_wishes(1, &file).unwrap(), 3);
        let read = [
            pulled(17, 400, 10_000_089, 5_000),
            pulled(18, 200, 11_301, 6_000),
            pulled(19, 200, 11_301, 6_000),
            pulled(20, 200, 11_301, 6_000),
        ];
        assert_eq!(db.add_read_wishes(1, &read).unwrap(), 1);
        assert_eq!(db.wishes(1).unwrap(), read);
        // Read again, or the file imported again: nothing new.
        assert_eq!(db.add_read_wishes(1, &read).unwrap(), 0);
        assert_eq!(db.add_wishes(1, &file).unwrap(), 0);
        assert_eq!(db.wish_count(1).unwrap(), 4);
    }

    #[test]
    fn an_imported_record_matching_a_read_one_is_not_added() {
        let mut db = Db::open_in_memory().unwrap();
        let read = [
            pulled(17, 400, 10_000_089, 5_000),
            pulled(18, 200, 11_301, 6_000),
        ];
        assert_eq!(db.add_read_wishes(1, &read).unwrap(), 2);
        let file = [
            pulled(900_001, 301, 10_000_089, 5_000),
            pulled(900_002, 200, 11_301, 6_000),
            pulled(900_003, 200, 11_301, 6_000),
            pulled(900_004, 302, 11_301, 6_000),
        ];
        assert_eq!(db.add_wishes(1, &file).unwrap(), 2);
        let ids: Vec<u64> = db.wishes(1).unwrap().iter().map(|w| w.id).collect();
        assert_eq!(ids, [17, 18, 900_003, 900_004]);
    }

    #[test]
    fn wishes_are_read_back_by_time_then_id() {
        let mut db = Db::open_in_memory().unwrap();
        let wishes = [
            pulled(5, 200, 11_301, 2_000),
            pulled(900_000, 200, 11_302, 1_000),
        ];
        db.add_wishes(1, &wishes).unwrap();
        let ids: Vec<u64> = db.wishes(1).unwrap().iter().map(|w| w.id).collect();
        assert_eq!(ids, [900_000, 5]);
    }

    #[test]
    fn the_same_id_is_kept_per_account() {
        let mut db = Db::open_in_memory().unwrap();
        db.add_wishes(1, &[wish(7, 301)]).unwrap();
        assert_eq!(db.add_wishes(2, &[wish(7, 301)]).unwrap(), 1);
        assert_eq!(db.wish_count(2).unwrap(), 1);
    }

    #[test]
    fn item_ids_are_filled_in_where_known() {
        let mut db = Db::open_in_memory().unwrap();
        let without = |id, name: &str| Wish {
            item_id: 0,
            name: name.to_owned(),
            item_type: "Weapon".to_owned(),
            ..wish(id, 301)
        };
        db.add_wishes(
            1,
            &[without(1, "Known"), without(2, "Unknown"), wish(3, 301)],
        )
        .unwrap();
        db.add_wishes(2, &[without(1, "Known")]).unwrap();
        let id_of = |item_type: &str, name: &str| {
            (item_type == "Weapon" && name == "Known").then_some(11_302)
        };
        assert_eq!(db.fill_item_ids(1, id_of).unwrap(), 1);
        let ids: Vec<u32> = db.wishes(1).unwrap().iter().map(|w| w.item_id).collect();
        assert_eq!(ids, [11_302, 0, 11_301]);
        let names: Vec<String> = db.wishes(1).unwrap().into_iter().map(|w| w.name).collect();
        assert_eq!(names, ["", "Unknown", ""]);
        // Another account's are left alone, and filling again finds nothing.
        assert_eq!(db.wishes(2).unwrap()[0].item_id, 0);
        assert_eq!(db.fill_item_ids(1, id_of).unwrap(), 0);
    }

    #[test]
    fn only_wishes_on_the_first_character_banner_move_to_the_second() {
        let mut db = Db::open_in_memory().unwrap();
        db.add_wishes(1, &[wish(1, 301), wish(2, 301), wish(3, 302)])
            .unwrap();
        db.add_wishes(2, &[wish(1, 301)]).unwrap();
        assert_eq!(db.move_to_second_banner(1, &[1, 3, 4]).unwrap(), 1);
        let types: Vec<u32> = db.wishes(1).unwrap().iter().map(|w| w.gacha_type).collect();
        assert_eq!(types, [400, 301, 302]);
        assert_eq!(db.wishes(2).unwrap()[0].gacha_type, 301);
        assert_eq!(db.move_to_second_banner(1, &[1]).unwrap(), 0);
    }

    #[test]
    fn only_wishes_without_an_item_id_keep_their_name() {
        let mut db = Db::open_in_memory().unwrap();
        let named = Wish {
            name: "Test Sword".to_owned(),
            item_type: "Weapon".to_owned(),
            ..wish(1, 301)
        };
        let without = Wish {
            id: 2,
            item_id: 0,
            ..named.clone()
        };
        db.add_wishes(1, &[named, without.clone()]).unwrap();
        let stored = db.wishes(1).unwrap();
        assert_eq!(stored, [wish(1, 301), without]);
    }

    #[test]
    fn the_migration_drops_the_rank_and_the_names_of_known_items() {
        let conn = rusqlite::Connection::open_in_memory().unwrap();
        let tx = conn.unchecked_transaction().unwrap();
        create_wishes(&tx).unwrap();
        tx.execute_batch(
            "INSERT INTO wishes VALUES (1, 1, 301, 11301, 'Test Sword', 'Weapon', 3, 5),
                                       (1, 2, 200, 0, 'Old Name', 'Weapon', 4, 6);",
        )
        .unwrap();
        drop_wish_details(&tx).unwrap();
        let columns: Vec<String> = tx
            .prepare("SELECT name FROM pragma_table_info('wishes')")
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .collect::<rusqlite::Result<_>>()
            .unwrap();
        assert_eq!(
            columns,
            [
                "uid",
                "id",
                "gacha_type",
                "item_id",
                "name",
                "item_type",
                "time"
            ]
        );
        let rows: Vec<(u64, u32, String, String, i64)> = tx
            .prepare("SELECT id, item_id, name, item_type, time FROM wishes ORDER BY id")
            .unwrap()
            .query_map([], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?))
            })
            .unwrap()
            .collect::<rusqlite::Result<_>>()
            .unwrap();
        assert_eq!(
            rows,
            [
                (1, 11_301, String::new(), String::new(), 5),
                (2, 0, "Old Name".to_owned(), "Weapon".to_owned(), 6),
            ]
        );
    }

    #[test]
    fn miliastra_wishes_are_added_once_and_kept_apart() {
        let mut db = Db::open_in_memory().unwrap();
        let ugc = |id: u64| UgcWish {
            id,
            schedule_id: "7".to_owned(),
            op_gacha_type: 1000,
            item_id: "123".to_owned(),
            item_name: "Test Outfit".to_owned(),
            item_type: "Test Kind".to_owned(),
            rank: 4,
            time: 5,
            is_up: (id == 2).then_some(true),
        };
        assert_eq!(db.add_ugc_wishes(3, &[ugc(2), ugc(1)]).unwrap(), 2);
        assert_eq!(db.add_ugc_wishes(3, &[ugc(1)]).unwrap(), 0);
        assert_eq!(db.ugc_wishes(3).unwrap(), [ugc(1), ugc(2)]);
        assert_eq!(db.wish_count(3).unwrap(), 0);
        db.add_wishes(1, &[wish(1, 301)]).unwrap();
        assert_eq!(db.wish_uids().unwrap(), [1, 3]);
    }

    fn ugc_wish(id: u64) -> UgcWish {
        UgcWish {
            id,
            schedule_id: "1".into(),
            op_gacha_type: 1000,
            item_id: "123".into(),
            item_name: String::new(),
            item_type: String::new(),
            rank: 4,
            time: 1,
            is_up: None,
        }
    }

    #[test]
    fn delete_wish_archive_scopes_both_tables_and_the_read_marker_to_one_uid() {
        let mut db = Db::open_in_memory().unwrap();
        let id = 9_007_199_254_740_997;
        for uid in [1, 2] {
            db.add_wishes(uid, &[wish(id, 301), wish(id + 1, 400)])
                .unwrap();
            db.add_ugc_wishes(uid, &[ugc_wish(id)]).unwrap();
            db.set_setting(&wish_read_at_key(uid), "100").unwrap();
        }
        db.set_setting("wishes.autoRead", "on").unwrap();
        db.set_setting("account:1:name", "test").unwrap();
        let before = db.wishes(2).unwrap();
        assert!(db.delete_wish_archive(1, &[id, id + 1], &[id]).unwrap());
        assert_eq!(db.wish_uids().unwrap(), [2]);
        assert!(db.wishes(1).unwrap().is_empty() && db.ugc_wishes(1).unwrap().is_empty());
        assert_eq!(db.wishes(2).unwrap(), before);
        assert_eq!(db.ugc_wishes(2).unwrap(), [ugc_wish(id)]);
        assert_eq!(db.setting(&wish_read_at_key(1)).unwrap(), None);
        assert_eq!(
            db.setting(&wish_read_at_key(2)).unwrap().as_deref(),
            Some("100")
        );
        assert_eq!(
            db.setting("wishes.autoRead").unwrap().as_deref(),
            Some("on")
        );
        assert_eq!(
            db.setting("account:1:name").unwrap().as_deref(),
            Some("test")
        );
    }

    #[test]
    fn delete_wish_archive_rejects_changed_empty_or_already_deleted_selections() {
        let mut db = Db::open_in_memory().unwrap();
        db.set_setting(&wish_read_at_key(1), "100").unwrap();
        assert!(!db.delete_wish_archive(1, &[], &[]).unwrap());
        db.add_ugc_wishes(1, &[ugc_wish(1), ugc_wish(3)]).unwrap();
        assert!(!db.delete_wish_archive(1, &[], &[1]).unwrap());
        // Same count but not the records that were confirmed.
        assert!(!db.delete_wish_archive(1, &[], &[1, 2]).unwrap());
        assert!(!db.delete_wish_archive(0, &[], &[1, 3]).unwrap());
        assert_eq!(db.ugc_wishes(1).unwrap(), [ugc_wish(1), ugc_wish(3)]);
        assert_eq!(
            db.setting(&wish_read_at_key(1)).unwrap().as_deref(),
            Some("100")
        );
        assert!(db.delete_wish_archive(1, &[], &[1, 3]).unwrap());
        assert!(!db.delete_wish_archive(1, &[], &[1, 3]).unwrap());
        db.add_wishes(2, &[wish(1, 200)]).unwrap();
        assert!(db.delete_wish_archive(2, &[1], &[]).unwrap());
        assert!(db.wish_uids().unwrap().is_empty());
    }

    #[test]
    fn delete_wish_archive_takes_the_confirmed_ids_in_any_order() {
        let mut db = Db::open_in_memory().unwrap();
        // The ids run against the times, as they do in some real histories.
        let wishes = [
            pulled(30, 301, 11_301, 1_000),
            pulled(20, 301, 11_301, 2_000),
            pulled(10, 301, 11_301, 3_000),
        ];
        let ugc = [(6, 1_000), (5, 2_000), (4, 3_000)].map(|(id, time)| UgcWish {
            time,
            ..ugc_wish(id)
        });
        for uid in [1, 2, 3] {
            db.add_wishes(uid, &wishes).unwrap();
            db.add_ugc_wishes(uid, &ugc).unwrap();
        }
        // As read back for the page.
        let ids: Vec<u64> = db.wishes(1).unwrap().iter().map(|w| w.id).collect();
        assert_eq!(ids, [30, 20, 10]);
        let ugc_ids: Vec<u64> = db.ugc_wishes(1).unwrap().iter().map(|w| w.id).collect();
        assert!(db.delete_wish_archive(1, &ids, &ugc_ids).unwrap());
        // The Miliastra Wonderland list alone out of the ids' order.
        assert!(
            db.delete_wish_archive(2, &[10, 20, 30], &[6, 4, 5])
                .unwrap()
        );
        assert_eq!(db.wish_uids().unwrap(), [3]);
    }

    #[test]
    fn delete_wish_archive_rejects_any_other_set_of_ids() {
        let mut db = Db::open_in_memory().unwrap();
        db.add_wishes(1, &[wish(1, 301), wish(2, 301), wish(3, 301)])
            .unwrap();
        db.add_ugc_wishes(1, &[ugc_wish(1), ugc_wish(2), ugc_wish(3)])
            .unwrap();
        let all: &[u64] = &[3, 2, 1];
        // Fewer, more, one replaced, repeated ids (with the same count too), none.
        let others: [&[u64]; 6] = [
            &[3, 1],
            &[4, 3, 2, 1],
            &[4, 2, 1],
            &[3, 2, 2, 1],
            &[3, 3, 1],
            &[],
        ];
        for other in others {
            assert!(!db.delete_wish_archive(1, other, all).unwrap());
            assert!(!db.delete_wish_archive(1, all, other).unwrap());
        }
        assert!(!db.delete_wish_archive(0, all, all).unwrap());
        assert_eq!(db.wish_count(1).unwrap(), 3);
        assert_eq!(db.ugc_wishes(1).unwrap().len(), 3);
        assert!(db.delete_wish_archive(1, all, all).unwrap());
    }

    #[test]
    fn delete_wish_archive_failure_rolls_back_ordinary_ugc_and_marker() {
        let mut db = Db::open_in_memory().unwrap();
        db.add_wishes(1, &[wish(1, 301)]).unwrap();
        db.add_ugc_wishes(1, &[ugc_wish(2)]).unwrap();
        db.set_setting(&wish_read_at_key(1), "100").unwrap();
        db.conn
            .execute_batch(
                "CREATE TEMP TRIGGER refuse_marker BEFORE DELETE ON settings
             BEGIN SELECT RAISE(ABORT, 'test failure'); END;",
            )
            .unwrap();
        assert!(db.delete_wish_archive(1, &[1], &[2]).is_err());
        assert_eq!(db.wishes(1).unwrap(), [wish(1, 301)]);
        assert_eq!(db.ugc_wishes(1).unwrap(), [ugc_wish(2)]);
        assert_eq!(
            db.setting(&wish_read_at_key(1)).unwrap().as_deref(),
            Some("100")
        );
    }

    #[test]
    fn a_record_id_beyond_i32_round_trips() {
        let mut db = Db::open_in_memory().unwrap();
        let id = 1_764_000_000_000_000_123;
        db.add_wishes(1, &[wish(id, 301)]).unwrap();
        assert_eq!(db.wishes(1).unwrap()[0].id, id);
    }
}
