// SPDX-License-Identifier: MIT
// Copyright (c) 2026 DGP-Studio (https://github.com/DGP-Studio)

//! The table of accounts' past challenge seasons. Nothing reads it or adds
//! to it: it stays for the records a database already holds, which go with
//! their account.

use anyhow::Result;
use rusqlite::Transaction;

pub(super) fn create_challenge_seasons(tx: &Transaction<'_>) -> Result<()> {
    tx.execute_batch(
        "
        CREATE TABLE challenge_seasons (
            uid INTEGER NOT NULL,
            -- abyss, theater or stygian.
            kind TEXT NOT NULL,
            -- The game's schedule id.
            season INTEGER NOT NULL,
            -- Where the record came from, such as Hutao.
            source TEXT NOT NULL,
            -- Unix milliseconds.
            updated_at INTEGER NOT NULL,
            -- The season's record as JSON.
            data TEXT NOT NULL,
            PRIMARY KEY (uid, kind, season)
        ) WITHOUT ROWID;
        ",
    )?;
    Ok(())
}
