// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Starting the game. Running elevated, the app starts it itself, which asks
//! nothing: only the game, checked while the file is held, so that it cannot
//! change in between. The files next to the game (its DLLs) are not checked:
//! a program that can change them gets to run as administrator, as it could
//! through any elevated start of the game. Otherwise Windows starts the game
//! and asks.

use std::io;
use std::path::Path;
use std::process::Command;

use super::Client;
use crate::win::{self, ElevateError};

/// Starts `client`'s game at `path`, returning its process ID.
pub(super) fn launch(
    client: Client,
    path: &Path,
    owner: Option<isize>,
) -> Result<u32, ElevateError> {
    if !win::grant::elevated() {
        return win::capture::open_game(path, owner);
    }
    // `_held` keeps the file the same from the check to the start.
    let (_held, exe) = win::grant::hold(path).map_err(ElevateError::Failed)?;
    if client.validate(&exe).is_err() {
        return Err(ElevateError::Failed(io::Error::other(
            "the file is not the game",
        )));
    }
    let mut game = Command::new(&exe);
    if let Some(dir) = exe.parent() {
        game.current_dir(dir);
    }
    game.spawn()
        .map(|child| child.id())
        .map_err(ElevateError::Failed)
}
