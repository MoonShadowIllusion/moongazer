// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Putting artifacts on a character in the game. Neither the character
//! screen nor its artifact list tells which character or piece it shows: a
//! click on a lock and one back make the game name the weapon or the piece,
//! and the weapon names its wielder. The character screen's grid, filtered
//! by the character's element and weapon type, holds the party and the few
//! characters that match; the cards are tried from where the character
//! should be. Each slot's list, its set filter off and its sort reset to by
//! level, shows its pieces in an order that follows from the account's data: the piece is clicked
//! where it should be and checked; a piece found elsewhere than predicted
//! tells how far off the cells are, and among pieces the order cannot tell
//! apart the others are tried.

use std::collections::{HashMap, HashSet};
use std::time::Duration;

use super::layout::Wardrobe;
use super::lock::{self, Changed, Game, Key, REPLY_WAIT, Stop};
use super::screen::Panels;

/// For a screen, a panel or the artifact list to open.
const OPEN_WAIT: Duration = Duration::from_millis(1200);
/// For Esc to close what it closes.
const BACK_WAIT: Duration = Duration::from_millis(900);
/// For a page, a tab or a choice to show.
const PAGE_WAIT: Duration = Duration::from_millis(500);
/// For the card clicked to show its character.
const CARD_WAIT: Duration = Duration::from_millis(600);
/// For the details beside the list to show the piece clicked.
const SELECT_WAIT: Duration = Duration::from_millis(250);
/// For the list to come to rest after a scroll.
const SCROLL_WAIT: Duration = Duration::from_millis(400);
/// For the dialog that asks whether to take the piece off another character.
const DIALOG_WAIT: Duration = Duration::from_millis(600);
/// Rounds of getting to the character screen: from a menu in a menu, Esc,
/// Esc, then its key.
const ROUNDS: usize = 4;
/// Tries for one piece besides those of the pieces it cannot be told from.
const TRIES: usize = 6;
/// Gear moves of others the game may confirm while one is waited for.
const OTHER_MOVES: usize = 4;
/// For the game to finish putting a piece on before the next click: a click
/// during its animation is lost.
const EQUIP_SETTLE: Duration = Duration::from_millis(1000);
/// Clicks on a tab before giving up.
const TAB_TRIES: usize = 3;

/// What the game shows and confirms besides [`Game`]'s.
pub trait Fitting: Game {
    /// The guids of the next gear move the game confirms within `wait`.
    fn next_equip(&mut self, wait: Duration) -> Result<Option<Vec<u64>>, Stop>;
    fn panels(&mut self) -> Result<Panels, Stop>;
}

/// A piece of a slot's list, as the list shows them by level.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Listed {
    pub guid: u64,
    /// The same for pieces whose order the data cannot tell.
    pub group: u32,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Piece {
    pub guid: u64,
    /// Flower to circlet, 0 to 4.
    pub slot: usize,
    /// Every piece of the slot, in the list's order.
    pub list: Vec<Listed>,
}

pub struct Outfit {
    /// The character's, by the weapon it wields.
    pub weapon: u64,
    /// The grid's filters: the element's (none for the Traveler) and the
    /// weapon type's, as [`Wardrobe`] places them.
    pub element: Option<usize>,
    pub weapon_type: usize,
    /// The card the character should be on, and how many there are at most.
    pub card: usize,
    pub cards: usize,
    /// At most one a slot.
    pub pieces: Vec<Piece>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Failure {
    Stopped(Stop),
    /// The character screen could not be brought up.
    NotCharacters,
    /// Its grid or the grid's filter did not open.
    NotGrid,
    /// No reply came to a click on a lock or a star.
    NoReply,
    /// A reply named something else than the click should have.
    Unexpected,
    /// A piece this account's data does not know.
    Unknown,
    /// The character was not among the grid's cards.
    CharacterNotFound,
    /// The artifact list did not open.
    NotList,
    /// Its set filter stayed on.
    Filtered,
    /// Its sort could not be reset.
    NotSorted,
    /// The piece was not found in its slot's list.
    NotFound(u64),
    /// The game did not confirm the piece put on.
    NotPutOn(u64),
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Failed {
    pub failure: Failure,
    pub changed: Changed,
}

impl From<Stop> for Failed {
    fn from(stop: Stop) -> Self {
        failed(Failure::Stopped(stop))
    }
}

/// From clicking a lock, which fails in no other ways.
impl From<lock::Failed> for Failed {
    fn from(from: lock::Failed) -> Self {
        Self {
            failure: match from.failure {
                lock::Failure::Stopped(stop) => Failure::Stopped(stop),
                lock::Failure::NoReply => Failure::NoReply,
                _ => Failure::Unexpected,
            },
            changed: from.changed,
        }
    }
}

fn failed(failure: Failure) -> Failed {
    Failed {
        failure,
        changed: Changed::Nothing,
    }
}

/// Puts each piece on the character. `done` hears each piece on.
pub fn run(
    game: &mut impl Fitting,
    wardrobe: &Wardrobe,
    outfit: &Outfit,
    mut done: impl FnMut(u64),
) -> Result<(), Failed> {
    // One left open from before.
    lock::close_hint(game)?;
    open_characters(game)?;
    find_character(game, wardrobe, outfit)?;
    game.click(wardrobe.artifact_page)?;
    game.pause(PAGE_WAIT)?;
    game.press(Key::Open)?;
    game.pause(OPEN_WAIT)?;
    if !game.panels()?.list {
        return Err(failed(Failure::NotList));
    }
    show_every_set(game, wardrobe)?;
    for piece in &outfit.pieces {
        put_on(game, wardrobe, piece)?;
        done(piece.guid);
    }
    Ok(())
}

/// Puts each outfit on in turn, stopping at the first that fails.
pub fn run_all(
    game: &mut impl Fitting,
    wardrobe: &Wardrobe,
    outfits: &[Outfit],
    mut done: impl FnMut(u64),
) -> Result<(), Failed> {
    for outfit in outfits {
        run(game, wardrobe, outfit, &mut done)?;
    }
    Ok(())
}

/// Brings up the character screen from wherever the game is: from the
/// artifact list, a panel or a dialog Esc steps back; elsewhere its key
/// opens it from the world, and where it does not, Esc steps back towards
/// the world for the next round.
fn open_characters(game: &mut impl Fitting) -> Result<(), Failed> {
    let mut panels = game.panels()?;
    for _ in 0..ROUNDS {
        if panels.characters {
            return Ok(());
        }
        if panels.inner() {
            game.press(Key::Back)?;
            game.pause(BACK_WAIT)?;
        } else {
            game.press(Key::Characters)?;
            game.pause(OPEN_WAIT)?;
            panels = game.panels()?;
            if panels.characters || panels.inner() {
                continue;
            }
            game.press(Key::Back)?;
            game.pause(BACK_WAIT)?;
        }
        panels = game.panels()?;
    }
    if panels.characters {
        Ok(())
    } else {
        Err(failed(Failure::NotCharacters))
    }
}

/// Clicks the lock at `at` and back: the game names the weapon or piece. A
/// piece's star, which that takes, is put back by the button at `star`.
fn name_at(game: &mut impl Game, at: (f64, f64), star: Option<(f64, f64)>) -> Result<u64, Failed> {
    let reply = lock::click_lock(game, at, REPLY_WAIT)?;
    let (guid, _) = lock::restore(game, at, star, reply)?;
    lock::settle_hint(game)?;
    Ok(guid)
}

/// Switches the character screen to the character: in its grid, filtered
/// by the character's element and weapon type, the cards are tried from the
/// one it should be on outwards, the later one first.
fn find_character(
    game: &mut impl Fitting,
    wardrobe: &Wardrobe,
    outfit: &Outfit,
) -> Result<(), Failed> {
    // The grid shows the page the character screen was on.
    game.click(wardrobe.weapon_page)?;
    game.pause(PAGE_WAIT)?;
    game.click(wardrobe.grid)?;
    game.pause(OPEN_WAIT)?;
    if !game.panels()?.grid {
        return Err(failed(Failure::NotGrid));
    }
    // A filter left on would be added to.
    game.click(wardrobe.clear)?;
    game.pause(PAGE_WAIT)?;
    game.click(wardrobe.filter)?;
    game.pause(OPEN_WAIT)?;
    if !game.panels()?.filter {
        return Err(failed(Failure::NotGrid));
    }
    let element = outfit.element.and_then(|at| wardrobe.elements.get(at));
    let weapon_type = wardrobe
        .weapon_types
        .get(outfit.weapon_type)
        .ok_or(failed(Failure::Unexpected))?;
    for at in element.into_iter().chain([weapon_type]) {
        game.click(*at)?;
        game.pause(SELECT_WAIT)?;
    }
    game.click(wardrobe.filter_confirm)?;
    game.pause(OPEN_WAIT)?;
    if !game.panels()?.grid {
        return Err(failed(Failure::NotGrid));
    }
    // Only the cards in view can be clicked.
    let cards = outfit.cards.min(wardrobe.card_columns * wardrobe.card_rows);
    let guess = outfit.card.min(cards.saturating_sub(1));
    let mut order: Vec<usize> = (0..cards).collect();
    order.sort_by_key(|card| (card.abs_diff(guess), *card < guess));
    for card in order {
        game.click(wardrobe.card(card))?;
        game.pause(CARD_WAIT)?;
        let weapon = name_at(game, wardrobe.grid_lock, None)?;
        tracing::info!(
            card,
            guess,
            found = weapon == outfit.weapon,
            "in-game equip: a card looked at"
        );
        if weapon == outfit.weapon {
            game.press(Key::Back)?;
            game.pause(BACK_WAIT)?;
            return if game.panels()?.characters {
                Ok(())
            } else {
                Err(failed(Failure::NotCharacters))
            };
        }
    }
    Err(failed(Failure::CharacterNotFound))
}

/// The artifact list as scrolled, kept to the notch.
struct Scroll<'a> {
    wardrobe: &'a Wardrobe,
    scroll: f64,
}

impl Scroll<'_> {
    /// Scrolls `cell` into view and returns its middle on screen.
    fn show(&mut self, game: &mut impl Game, cell: i64) -> Result<(f64, f64), Stop> {
        let w = self.wardrobe;
        let columns = i64::from(w.columns);
        #[expect(
            clippy::cast_precision_loss,
            reason = "a slot's list has a few hundred rows at most"
        )]
        let (row, column) = (
            cell.div_euclid(columns) as f64,
            cell.rem_euclid(columns) as f64,
        );
        let top = w.first.1 - w.step.1 / 2.0;
        let bottom = w.first.1 + (f64::from(w.rows) - 0.5) * w.step.1;
        let y = w.first.1 + row * w.step.1 - self.scroll;
        if y < top || y > bottom {
            // Its row to the top of the view.
            #[expect(
                clippy::cast_possible_truncation,
                reason = "a slot's list is a few thousand notches long at most"
            )]
            let notches = ((row * w.step.1 - self.scroll) / w.notch).round() as i32;
            game.wheel(w.first, -notches)?;
            game.pause(SCROLL_WAIT)?;
            self.scroll += f64::from(notches) * w.notch;
        }
        Ok((
            w.first.0 + column * w.step.0,
            w.first.1 + row * w.step.1 - self.scroll,
        ))
    }
}

/// Turns the list's set filter off: it is one for all slots, and keeps the
/// sets picked.
fn show_every_set(game: &mut impl Fitting, wardrobe: &Wardrobe) -> Result<(), Failed> {
    if !game.panels()?.set_filter {
        return Ok(());
    }
    game.click(wardrobe.set_filter)?;
    game.pause(PAGE_WAIT)?;
    let panels = game.panels()?;
    if panels.list && !panels.set_filter {
        Ok(())
    } else {
        Err(failed(Failure::Filtered))
    }
}

/// Resets the list's sort, which leaves it by level.
fn sort_by_level(game: &mut impl Fitting, wardrobe: &Wardrobe) -> Result<(), Failed> {
    game.click(wardrobe.sort)?;
    game.pause(OPEN_WAIT)?;
    if !game.panels()?.sort {
        return Err(failed(Failure::NotSorted));
    }
    game.click(wardrobe.sort_reset)?;
    game.pause(PAGE_WAIT)?;
    game.click(wardrobe.sort_confirm)?;
    game.pause(OPEN_WAIT)?;
    if game.panels()?.list {
        Ok(())
    } else {
        Err(failed(Failure::NotSorted))
    }
}

/// Finds the piece in its slot's list and puts it on. The cell it should be
/// in comes first, then the other cells of the pieces it cannot be told
/// from; a piece found that can be told apart tells where the cells are.
fn put_on(game: &mut impl Fitting, wardrobe: &Wardrobe, piece: &Piece) -> Result<(), Failed> {
    let mut on_tab = false;
    for _ in 0..TAB_TRIES {
        game.click(wardrobe.slots[piece.slot])?;
        game.pause(PAGE_WAIT)?;
        if game.panels()?.slot == Some(piece.slot) {
            on_tab = true;
            break;
        }
    }
    if !on_tab {
        return Err(failed(Failure::NotList));
    }
    sort_by_level(game, wardrobe)?;
    let place: HashMap<u64, i64> = piece
        .list
        .iter()
        .zip(0..)
        .map(|(listed, index)| (listed.guid, index))
        .collect();
    let target = *place
        .get(&piece.guid)
        .ok_or(failed(Failure::NotFound(piece.guid)))?;
    let group = |index: i64| {
        usize::try_from(index)
            .ok()
            .and_then(|index| piece.list.get(index))
            .map(|listed| listed.group)
    };
    let alike: Vec<i64> = (0..)
        .take(piece.list.len())
        .filter(|index| group(*index) == group(target))
        .collect();
    let mut scroll = Scroll {
        wardrobe,
        scroll: 0.0,
    };
    let mut shift = 0;
    let mut tried = HashSet::new();
    let mut last = None;
    for _ in 0..TRIES + alike.len() {
        let Some(cell) = std::iter::once(target)
            .chain(alike.iter().copied())
            .map(|index| index + shift)
            .find(|cell| *cell >= 0 && !tried.contains(cell))
        else {
            break;
        };
        tried.insert(cell);
        let at = scroll.show(game, cell)?;
        game.click(at)?;
        game.pause(SELECT_WAIT)?;
        let guid = name_at(game, wardrobe.piece_lock, Some(wardrobe.piece_star))?;
        let found = place.get(&guid).copied();
        tracing::info!(
            slot = piece.slot,
            cell,
            target,
            found = found.unwrap_or(-1),
            "in-game equip: a piece looked at"
        );
        if guid == piece.guid {
            return replace(game, wardrobe, guid);
        }
        let Some(found) = found else {
            return Err(failed(Failure::Unknown));
        };
        if last == Some(guid) {
            // The click picked nothing: past the list's end.
            break;
        }
        last = Some(guid);
        if group(found) != group(target) {
            shift = cell - found;
        }
    }
    Err(failed(Failure::NotFound(piece.guid)))
}

/// Puts on the piece picked in the list, unless the character wears it
/// already: R would take it off.
fn replace(game: &mut impl Fitting, wardrobe: &Wardrobe, guid: u64) -> Result<(), Failed> {
    let panels = game.panels()?;
    if panels.take_off {
        return Ok(());
    }
    if !panels.list {
        return Err(failed(Failure::Unexpected));
    }
    game.press(Key::Replace)?;
    game.pause(DIALOG_WAIT)?;
    if game.panels()?.dialog {
        game.click(wardrobe.confirm)?;
    }
    for _ in 0..=OTHER_MOVES {
        match game.next_equip(REPLY_WAIT)? {
            Some(guids) if guids.contains(&guid) => {
                game.pause(EQUIP_SETTLE)?;
                return Ok(());
            }
            Some(_) => {}
            None => break,
        }
    }
    Err(failed(Failure::NotPutOn(guid)))
}

#[cfg(test)]
mod tests;
