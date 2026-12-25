// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

use std::collections::HashMap;
use std::time::Duration;

use super::*;
use crate::ingame::fake_locks::{Faults, Locks, take};
use crate::ingame::lock::Reply;
use crate::ingame::screen::{self, Hint, Screen};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Shown {
    World,
    Characters,
    Grid,
    Filter,
    List,
    Sort,
    Dialog,
}

/// The game: characters by index, each wielding the weapon `WEAPON + index`
/// and of the element and weapon type `kinds` gives; pieces in their slots'
/// lists, worn by whom `worn` says.
struct FakeGame {
    shown: Shown,
    on_weapon_page: bool,
    /// Menus over the world that Esc closes one at a time; C does nothing in
    /// them.
    menus: u32,
    kinds: Vec<(usize, usize)>,
    party: Vec<usize>,
    /// The character the screen shows.
    at: usize,
    /// The filter's choices.
    elements: Vec<usize>,
    weapon_types: Vec<usize>,
    /// The characters on the grid's cards.
    cards: Vec<usize>,
    /// Each slot's list sorted by level, and as the player left it.
    by_level: [Vec<u64>; 5],
    left: [Vec<u64>; 5],
    sorted: [bool; 5],
    worn: HashMap<u64, usize>,
    locks: Locks,
    slot: usize,
    scroll: f64,
    selected: Option<u64>,
    /// The gear moves the game confirms, each with the time it is read.
    equips: Vec<(Duration, Vec<u64>)>,
    /// Whether a piece put on also has its lock sent, read as long again
    /// after.
    sends_lock: bool,
    /// A piece the dialog asks about.
    asked: Option<u64>,
    keys: Vec<Key>,
    replaced: usize,
    /// Whether a lock click gets a reply.
    replies: bool,
    /// Whether the list shows only every third piece, for its set filter.
    set_filter: bool,
    /// Whether the set filter's switch answers.
    switches: bool,
}

const W: Wardrobe = Wardrobe::TEST;
const WEAPON: u64 = (7 << 32) + 50_000;
const AVATAR: u64 = (7 << 32) + 90_000;

fn piece_guid(slot: usize, n: usize) -> u64 {
    (7 << 32) + 1000 * (slot as u64 + 1) + n as u64
}

impl FakeGame {
    /// `characters` of them, of the element `index % 7` and weapon type
    /// `index % 5`, the first four the party; each slot's list `pieces` long
    /// and left in reverse, none worn.
    fn new(characters: usize, pieces: usize) -> Self {
        let by_level: [Vec<u64>; 5] =
            std::array::from_fn(|slot| (0..pieces).map(|n| piece_guid(slot, n)).collect());
        Self {
            shown: Shown::World,
            on_weapon_page: false,
            menus: 0,
            kinds: (0..characters).map(|n| (n % 7, n % 5)).collect(),
            party: (0..4.min(characters)).collect(),
            at: 0,
            elements: Vec::new(),
            weapon_types: Vec::new(),
            cards: Vec::new(),
            left: by_level
                .clone()
                .map(|list| list.into_iter().rev().collect()),
            by_level,
            sorted: [false; 5],
            worn: HashMap::new(),
            locks: Locks::default(),
            slot: 0,
            scroll: 0.0,
            selected: None,
            equips: Vec::new(),
            sends_lock: false,
            asked: None,
            keys: Vec::new(),
            replaced: 0,
            replies: true,
            set_filter: false,
            switches: true,
        }
    }

    fn list(&self) -> Vec<u64> {
        let list = if self.sorted[self.slot] {
            &self.by_level[self.slot]
        } else {
            &self.left[self.slot]
        };
        let step = if self.set_filter { 3 } else { 1 };
        list.iter().step_by(step).copied().collect()
    }

    fn slot_of(&self, guid: u64) -> usize {
        usize::try_from((guid - (7 << 32)) / 1000 - 1).expect("a piece of the game")
    }

    fn toggle(&mut self, guid: u64) {
        if !self.replies {
            return;
        }
        self.locks.click(guid);
    }

    /// The party, then the others that match the filter.
    fn filtered(&self) -> Vec<usize> {
        let matches = |n: &usize| {
            let (element, weapon_type) = self.kinds[*n];
            (self.elements.is_empty() || self.elements.contains(&element))
                && (self.weapon_types.is_empty() || self.weapon_types.contains(&weapon_type))
        };
        let others = (0..self.kinds.len()).filter(|n| !self.party.contains(n) && matches(n));
        self.party.iter().copied().chain(others).collect()
    }

    fn cell_at(&self, at: (f64, f64)) -> Option<usize> {
        let row = (at.1 + self.scroll - W.first.1) / W.step.1;
        let column = (at.0 - W.first.0) / W.step.0;
        let on_cell = |place: f64| (place - place.round()).abs() < 0.35;
        if !on_cell(row) || !on_cell(column) || column.round() >= f64::from(W.columns) {
            return None;
        }
        #[expect(clippy::cast_possible_truncation, reason = "a test list")]
        let (row, column) = (row.round() as i64, column.round() as i64);
        usize::try_from(row * i64::from(W.columns) + column).ok()
    }

    /// Puts the piece on the character shown, as the game does: what it
    /// wore in that slot goes to the piece's wearer, if any.
    fn equip(&mut self, guid: u64) {
        let character = self.at;
        let slot = self.slot_of(guid);
        let before = self.worn.get(&guid).copied();
        let old = self
            .worn
            .iter()
            .find(|(worn, by)| **by == character && self.slot_of(**worn) == slot)
            .map(|(worn, _)| *worn);
        self.worn.insert(guid, character);
        let at = self.locks.now + self.locks.delay;
        self.equips
            .push((at, vec![guid, AVATAR + character as u64]));
        if self.sends_lock {
            self.locks.send(guid, false, at + self.locks.delay);
        }
        if let Some(old) = old {
            self.worn.remove(&old);
            if let Some(before) = before {
                self.worn.insert(old, before);
                self.equips.push((at, vec![old, AVATAR + before as u64]));
            }
        }
        self.replaced += 1;
    }

    fn worn_by(&self, guid: u64) -> Option<usize> {
        self.worn.get(&guid).copied()
    }

    fn all_unlocked(&self) -> bool {
        self.locks.locked.values().all(|locked| !locked)
    }
}

fn toggle_in(choices: &mut Vec<usize>, choice: usize) {
    if let Some(at) = choices.iter().position(|each| *each == choice) {
        choices.remove(at);
    } else {
        choices.push(choice);
    }
}

impl Game for FakeGame {
    fn click(&mut self, at: (f64, f64)) -> Result<(), Stop> {
        self.locks.check()?;
        if self.locks.hint_takes(at) {
            return Ok(());
        }
        match self.shown {
            Shown::Characters if at == W.weapon_page => self.on_weapon_page = true,
            Shown::Characters if at == W.artifact_page => self.on_weapon_page = false,
            Shown::Characters if at == W.grid => {
                self.shown = Shown::Grid;
                self.cards = self.filtered();
            }
            Shown::Grid if at == W.clear => {
                self.elements.clear();
                self.weapon_types.clear();
                self.cards = self.filtered();
            }
            Shown::Grid if at == W.filter => self.shown = Shown::Filter,
            Shown::Grid if at == W.grid_lock && self.on_weapon_page => {
                self.toggle(WEAPON + self.at as u64);
            }
            Shown::Grid => {
                if let Some(card) = (0..20).find(|card| W.card(*card) == at)
                    && let Some(character) = self.cards.get(card)
                {
                    self.at = *character;
                }
            }
            Shown::Filter if at == W.filter_confirm => {
                self.shown = Shown::Grid;
                self.cards = self.filtered();
            }
            Shown::Filter => {
                if let Some(element) = W.elements.iter().position(|each| *each == at) {
                    toggle_in(&mut self.elements, element);
                } else if let Some(weapon_type) = W.weapon_types.iter().position(|each| *each == at)
                {
                    toggle_in(&mut self.weapon_types, weapon_type);
                }
            }
            Shown::List if at == W.piece_lock => {
                if let Some(guid) = self.selected {
                    self.toggle(guid);
                }
            }
            Shown::List if at == W.piece_star => {
                if let Some(guid) = self.selected {
                    self.locks.click_star(guid);
                }
            }
            Shown::List if at == W.sort => self.shown = Shown::Sort,
            Shown::List if at == W.set_filter => {
                if self.switches {
                    self.set_filter = !self.set_filter;
                }
            }
            Shown::List => {
                if let Some(slot) = W.slots.iter().position(|tab| *tab == at) {
                    self.slot = slot;
                    self.scroll = 0.0;
                    self.selected = self.list().first().copied();
                } else if let Some(cell) = self.cell_at(at)
                    && let Some(guid) = self.list().get(cell)
                {
                    self.selected = Some(*guid);
                }
            }
            Shown::Sort if at == W.sort_reset => self.sorted[self.slot] = true,
            Shown::Sort if at == W.sort_confirm => {
                self.shown = Shown::List;
                self.scroll = 0.0;
            }
            Shown::Dialog if at == W.confirm => {
                self.shown = Shown::List;
                if let Some(guid) = self.asked.take() {
                    self.equip(guid);
                }
            }
            _ => {}
        }
        Ok(())
    }

    fn wheel(&mut self, _: (f64, f64), notches: i32) -> Result<(), Stop> {
        if self.locks.hint().is_some() {
            return Ok(());
        }
        let rows = self.list().len().div_ceil(W.columns as usize);
        #[expect(clippy::cast_precision_loss, reason = "a test list")]
        let max = ((rows as f64 - f64::from(W.rows)) * W.step.1).max(0.0);
        self.scroll = (self.scroll - f64::from(notches) * W.notch).clamp(0.0, max);
        Ok(())
    }

    fn next_lock(&mut self, wait: Duration) -> Result<Option<Reply>, Stop> {
        self.locks.next(wait)
    }

    fn pause(&mut self, wait: Duration) -> Result<(), Stop> {
        self.locks.now += wait;
        self.locks.check()
    }

    fn look(&mut self) -> Result<Screen, Stop> {
        Ok(Screen {
            shown: screen::Shown::Unknown,
            in_order: false,
            thumb: None,
        })
    }

    fn hint(&mut self) -> Result<Option<Hint>, Stop> {
        self.locks.check()?;
        Ok(self.locks.hint())
    }

    fn crafted(&mut self) -> Result<Option<bool>, Stop> {
        Ok(None)
    }

    fn drag(&mut self, _: (f64, f64), _: (f64, f64)) -> Result<(), Stop> {
        Ok(())
    }

    fn press(&mut self, key: Key) -> Result<(), Stop> {
        self.keys.push(key);
        if self.locks.hint().is_some() {
            return Ok(());
        }
        match (self.shown, key) {
            (Shown::World, Key::Characters) if self.menus == 0 => {
                self.shown = Shown::Characters;
                self.on_weapon_page = false;
                self.at = self.party[0];
            }
            (Shown::World, Key::Back) if self.menus == 0 => self.menus = 1,
            (Shown::World, Key::Back) => self.menus -= 1,
            (Shown::Characters, Key::Open) if !self.on_weapon_page => {
                self.shown = Shown::List;
                self.slot = 0;
                self.scroll = 0.0;
                self.selected = None;
            }
            (Shown::Characters, Key::Back) => self.shown = Shown::World,
            (Shown::Grid | Shown::List, Key::Back) => self.shown = Shown::Characters,
            (Shown::Filter, Key::Back) => self.shown = Shown::Grid,
            (Shown::Sort | Shown::Dialog, Key::Back) => self.shown = Shown::List,
            (Shown::List, Key::Replace) => {
                let guid = self.selected.expect("a piece picked");
                match self.worn_by(guid) {
                    Some(by) if by == self.at => panic!("R would take it off"),
                    Some(_) => {
                        self.asked = Some(guid);
                        self.shown = Shown::Dialog;
                    }
                    None => self.equip(guid),
                }
            }
            _ => {}
        }
        Ok(())
    }
}

impl Fitting for FakeGame {
    fn next_equip(&mut self, wait: Duration) -> Result<Option<Vec<u64>>, Stop> {
        Ok(take(&mut self.equips, &mut self.locks.now, wait))
    }

    fn panels(&mut self) -> Result<Panels, Stop> {
        if self.locks.hint().is_some() {
            return Ok(Panels::default());
        }
        let worn = self
            .selected
            .is_some_and(|guid| self.worn_by(guid) == Some(self.at));
        let list = self.shown == Shown::List;
        Ok(Panels {
            characters: self.shown == Shown::Characters,
            list,
            dialog: self.shown == Shown::Dialog,
            take_off: list && worn,
            grid: self.shown == Shown::Grid,
            filter: self.shown == Shown::Filter,
            sort: self.shown == Shown::Sort,
            set_filter: list && self.set_filter,
            slot: list.then_some(self.slot),
        })
    }
}

/// The piece `n` of `slot`, the data predicting the list as the game sorts
/// it, each piece in a group of its own.
fn piece(game: &FakeGame, slot: usize, n: usize) -> Piece {
    Piece {
        guid: piece_guid(slot, n),
        slot,
        list: game.by_level[slot]
            .iter()
            .zip(0..)
            .map(|(guid, group)| Listed { guid: *guid, group })
            .collect(),
    }
}

/// The outfit for `character`, its card guessed as the party and then the
/// characters of its kinds.
fn outfit(game: &FakeGame, character: usize, pieces: &[Piece]) -> Outfit {
    let (element, weapon_type) = game.kinds[character];
    let others: Vec<usize> = (0..game.kinds.len())
        .filter(|n| game.kinds[*n] == (element, weapon_type) && !game.party.contains(n))
        .collect();
    let rank = others.iter().position(|n| *n == character).unwrap_or(0);
    Outfit {
        weapon: WEAPON + character as u64,
        element: Some(element),
        weapon_type,
        card: 4 + rank,
        cards: 4 + others.len(),
        pieces: pieces.to_vec(),
    }
}

fn dress(game: &mut FakeGame, character: usize, pieces: &[Piece]) -> Result<Vec<u64>, Failed> {
    let outfit = outfit(game, character, pieces);
    let mut done = Vec::new();
    run(game, &W, &outfit, |guid| done.push(guid))?;
    Ok(done)
}

#[test]
fn the_pieces_go_on_the_character_from_the_world() {
    let mut game = FakeGame::new(40, 12);
    let pieces = [piece(&game, 0, 3), piece(&game, 2, 7), piece(&game, 4, 0)];
    let done = dress(&mut game, 17, &pieces).unwrap();
    assert_eq!(done, pieces.clone().map(|piece| piece.guid));
    assert!(
        pieces
            .iter()
            .all(|piece| game.worn_by(piece.guid) == Some(17))
    );
    assert!(game.all_unlocked());
    assert_eq!(game.replaced, 3);
    // Straight there: the card, then each piece's cell.
    assert_eq!(game.locks.locked.len(), 1 + 3);
}

#[test]
fn a_filter_left_on_is_cleared_first() {
    let mut game = FakeGame::new(40, 4);
    game.elements = vec![2, 5];
    game.weapon_types = vec![1];
    let pieces = [piece(&game, 0, 1)];
    dress(&mut game, 24, &pieces).unwrap();
    assert_eq!(game.worn_by(piece_guid(0, 1)), Some(24));
}

#[test]
fn a_set_filter_left_on_is_turned_off_first() {
    let mut game = FakeGame::new(10, 40);
    game.set_filter = true;
    let pieces = [piece(&game, 0, 17), piece(&game, 3, 7)];
    dress(&mut game, 6, &pieces).unwrap();
    assert!(!game.set_filter);
    assert_eq!(game.worn_by(piece_guid(0, 17)), Some(6));
    assert_eq!(game.worn_by(piece_guid(3, 7)), Some(6));
    // Straight there: the card, then each piece's cell.
    assert_eq!(game.locks.locked.len(), 1 + 2);
}

#[test]
fn a_set_filter_that_stays_on_stops_before_any_piece() {
    let mut game = FakeGame::new(10, 40);
    game.set_filter = true;
    game.switches = false;
    let pieces = [piece(&game, 0, 31)];
    let failed = dress(&mut game, 6, &pieces).unwrap_err();
    assert_eq!(failed.failure, Failure::Filtered);
    assert!(game.all_unlocked());
    assert_eq!(game.replaced, 0);
}

#[test]
fn a_character_in_the_party_is_found_on_the_cards_before() {
    let mut game = FakeGame::new(40, 4);
    game.party = vec![30, 12, 2];
    for target in [12, 2, 30] {
        game.shown = Shown::World;
        let pieces = [piece(&game, 0, target % 4)];
        dress(&mut game, target, &pieces).unwrap();
        assert_eq!(game.at, target);
    }
}

#[test]
fn a_character_not_on_the_cards_stops_before_the_list() {
    let mut game = FakeGame::new(40, 4);
    let pieces = [piece(&game, 0, 1)];
    let mut wrong = outfit(&game, 17, &pieces);
    wrong.weapon = WEAPON + 999;
    let failed = run(&mut game, &W, &wrong, |_| {}).unwrap_err();
    assert_eq!(failed.failure, Failure::CharacterNotFound);
    assert!(game.all_unlocked());
    assert_eq!(game.replaced, 0);
}

#[test]
fn a_piece_another_character_wears_is_taken_after_the_dialog() {
    let mut game = FakeGame::new(10, 8);
    game.worn.insert(piece_guid(1, 5), 3);
    game.worn.insert(piece_guid(1, 2), 6);
    let pieces = [piece(&game, 1, 5)];
    dress(&mut game, 6, &pieces).unwrap();
    assert_eq!(game.worn_by(piece_guid(1, 5)), Some(6));
    // Swapped: the one character 6 wore goes to character 3.
    assert_eq!(game.worn_by(piece_guid(1, 2)), Some(3));
    assert!(game.all_unlocked());
}

#[test]
fn pieces_the_order_cannot_tell_apart_are_tried_in_turn() {
    let mut game = FakeGame::new(10, 40);
    let mut wanted = piece(&game, 2, 13);
    wanted.list = (0..40)
        .map(|n| Listed {
            guid: piece_guid(2, n),
            group: if (10..20).contains(&n) {
                10
            } else {
                u32::try_from(n).unwrap()
            },
        })
        .collect();
    // The game lists 10 to 19 the other way round.
    game.by_level[2][10..20].reverse();
    dress(&mut game, 5, &[wanted]).unwrap();
    assert_eq!(game.worn_by(piece_guid(2, 13)), Some(5));
    assert!(game.all_unlocked());
}

#[test]
fn pieces_gone_since_the_data_move_the_cells_back() {
    let mut game = FakeGame::new(10, 120);
    let wanted = piece(&game, 3, 90);
    game.by_level[3].retain(|guid| *guid != piece_guid(3, 4) && *guid != piece_guid(3, 50));
    dress(&mut game, 5, &[wanted]).unwrap();
    assert_eq!(game.worn_by(piece_guid(3, 90)), Some(5));
    assert!(game.all_unlocked());
}

#[test]
fn a_piece_far_down_its_list_is_reached_by_scrolling() {
    let mut game = FakeGame::new(5, 63);
    // The last row, which the list stops short of scrolling to the top.
    let pieces = [
        piece(&game, 0, 45),
        piece(&game, 1, 62),
        piece(&game, 2, 21),
    ];
    dress(&mut game, 2, &pieces).unwrap();
    assert!(
        pieces
            .iter()
            .all(|piece| game.worn_by(piece.guid) == Some(2))
    );
    assert!(game.all_unlocked());
}

#[test]
fn a_piece_worn_already_is_not_taken_off() {
    let mut game = FakeGame::new(5, 8);
    game.worn.insert(piece_guid(0, 4), 2);
    let pieces = [piece(&game, 0, 4)];
    let done = dress(&mut game, 2, &pieces).unwrap();
    assert_eq!(done, [piece_guid(0, 4)]);
    assert_eq!(game.replaced, 0);
}

#[test]
fn a_piece_not_in_its_list_stops_with_every_lock_back() {
    let mut game = FakeGame::new(5, 9);
    let wanted = piece(&game, 0, 6);
    game.by_level[0].retain(|guid| *guid != wanted.guid);
    let failed = dress(&mut game, 1, std::slice::from_ref(&wanted)).unwrap_err();
    assert_eq!(failed.failure, Failure::NotFound(wanted.guid));
    assert!(game.all_unlocked());
    assert_eq!(game.replaced, 0);
}

#[test]
fn esc_steps_back_from_menus_and_the_list() {
    let mut menus = FakeGame::new(5, 4);
    menus.menus = 2;
    let pieces = [piece(&menus, 0, 1)];
    dress(&mut menus, 0, &pieces).unwrap();
    assert_eq!(
        menus.keys[..5],
        [
            Key::Characters,
            Key::Back,
            Key::Characters,
            Key::Back,
            Key::Characters
        ]
    );
    let mut list = FakeGame::new(5, 4);
    list.shown = Shown::List;
    let pieces = [piece(&list, 0, 1)];
    dress(&mut list, 0, &pieces).unwrap();
    assert_eq!(list.keys[0], Key::Back);
}

#[test]
fn outfits_go_on_in_turn_the_next_from_the_list() {
    let mut game = FakeGame::new(20, 8);
    // The first takes the flower the second wears; the second then gets its
    // own, wherever the swap left it.
    game.worn.insert(piece_guid(0, 2), 9);
    game.worn.insert(piece_guid(0, 5), 13);
    let first = [piece(&game, 0, 2), piece(&game, 3, 1)];
    let second = [piece(&game, 0, 5), piece(&game, 3, 4)];
    let outfits = [outfit(&game, 13, &first), outfit(&game, 9, &second)];
    let mut done = Vec::new();
    run_all(&mut game, &W, &outfits, |guid| done.push(guid)).unwrap();
    assert_eq!(done.len(), 4);
    for (piece, character) in [
        (&first[0], 13),
        (&first[1], 13),
        (&second[0], 9),
        (&second[1], 9),
    ] {
        assert_eq!(game.worn_by(piece.guid), Some(character));
    }
    assert!(game.all_unlocked());
}

#[test]
fn a_failed_outfit_stops_those_after_it() {
    let mut game = FakeGame::new(20, 8);
    let first = [piece(&game, 0, 2)];
    let second = [piece(&game, 1, 3)];
    let mut wrong = outfit(&game, 13, &first);
    wrong.weapon = WEAPON + 999;
    let outfits = [wrong, outfit(&game, 9, &second)];
    let failed = run_all(&mut game, &W, &outfits, |_| {}).unwrap_err();
    assert_eq!(failed.failure, Failure::CharacterNotFound);
    assert_eq!(game.worn_by(piece_guid(1, 3)), None);
}

#[test]
fn replies_read_seconds_late_still_count() {
    let mut game = FakeGame::new(40, 12);
    game.locks.delay = Duration::from_secs(3);
    // Swapped with character 3: two gear moves for one piece.
    game.worn.insert(piece_guid(0, 3), 3);
    game.worn.insert(piece_guid(0, 6), 17);
    let pieces = [piece(&game, 0, 3), piece(&game, 2, 7)];
    dress(&mut game, 17, &pieces).unwrap();
    assert!(
        pieces
            .iter()
            .all(|piece| game.worn_by(piece.guid) == Some(17))
    );
    assert!(game.all_unlocked());
}

#[test]
fn a_lock_sent_with_the_piece_before_is_not_taken_for_a_reply() {
    let mut game = FakeGame::new(10, 12);
    game.locks.delay = Duration::from_secs(3);
    game.sends_lock = true;
    let pieces = [piece(&game, 0, 3), piece(&game, 2, 7), piece(&game, 4, 1)];
    dress(&mut game, 6, &pieces).unwrap();
    assert!(
        pieces
            .iter()
            .all(|piece| game.worn_by(piece.guid) == Some(6))
    );
    assert!(game.all_unlocked());
    // Straight there: the card, then each piece's cell.
    assert_eq!(game.locks.locked.len(), 1 + 3);
}

#[test]
fn no_reply_stops_with_the_weapon_picked_to_check() {
    let mut game = FakeGame::new(5, 4);
    game.replies = false;
    let pieces = [piece(&game, 0, 1)];
    let failed = dress(&mut game, 3, &pieces).unwrap_err();
    assert_eq!(
        failed,
        Failed {
            failure: Failure::NoReply,
            changed: Changed::Unknown
        }
    );
    assert_eq!(game.replaced, 0);
}

#[test]
fn starred_pieces_put_on_or_hit_by_mistake_keep_their_stars() {
    let mut game = FakeGame::new(10, 12);
    let pieces = [piece(&game, 0, 3), piece(&game, 2, 7)];
    // One gone since the data: the cell after the second piece's is hit first.
    game.by_level[2].retain(|guid| *guid != piece_guid(2, 1));
    let starred = [piece_guid(0, 3), piece_guid(2, 7), piece_guid(2, 8)];
    for guid in starred {
        game.locks.star(guid);
    }
    dress(&mut game, 6, &pieces).unwrap();
    assert!(
        pieces
            .iter()
            .all(|piece| game.worn_by(piece.guid) == Some(6))
    );
    assert_eq!(game.locks.starred, starred.into());
    assert!(starred.iter().all(|guid| game.locks.locked[guid]));
}

#[test]
fn a_star_not_confirmed_stops_before_the_piece_goes_on() {
    let guid = piece_guid(0, 3);
    // The weapon's two clicks, the piece's two, then its star's.
    for (faults, failure) in [
        (
            Faults {
                missed: vec![4],
                ..Faults::default()
            },
            Failure::NoReply,
        ),
        (
            Faults {
                stop_after: Some(3),
                ..Faults::default()
            },
            Failure::Stopped(Stop::User),
        ),
    ] {
        let mut game = FakeGame::new(10, 12);
        game.locks.star(guid);
        game.locks.faults = faults;
        let pieces = [piece(&game, 0, 3)];
        let failed = dress(&mut game, 6, &pieces).unwrap_err();
        let changed = Changed::Star(guid);
        assert_eq!(failed, Failed { failure, changed });
        assert_eq!(game.replaced, 0);
    }
}

#[test]
fn a_hint_a_lock_or_a_star_brings_up_is_closed_before_going_on() {
    let first = piece_guid(0, 3);
    let after = |ms| Duration::from_millis(ms);
    // The weapon's two clicks, the piece's two and its star's, then the next
    // piece's two; and a hint after every one of them.
    let mut cases: Vec<Vec<usize>> = (0..7).map(|click| vec![click]).collect();
    cases.push((0..7).collect());
    for clicks in cases {
        // With the click, and after its reply.
        for late in [0, 100, 250] {
            let mut game = FakeGame::new(10, 12);
            game.locks.star(first);
            game.locks.faults.hints = clicks.iter().map(|n| (*n, after(late))).collect();
            let pieces = [piece(&game, 0, 3), piece(&game, 2, 7)];
            dress(&mut game, 6, &pieces).unwrap();
            let on = |piece: &Piece| game.worn_by(piece.guid) == Some(6);
            assert!(pieces.iter().all(on), "{clicks:?} {late}");
            assert_eq!(game.locks.starred, [first].into(), "{clicks:?} {late}");
            let locked = |guid: &u64| game.locks.locked[guid];
            assert!(locked(&first), "{clicks:?} {late}");
            assert!(!locked(&(WEAPON + 6)) && !locked(&pieces[1].guid));
            assert_eq!(game.locks.clicks, 7, "{clicks:?} {late}");
            assert_eq!(game.locks.hinted(), (clicks.len(), clicks.len(), 0));
        }
    }
}

#[test]
fn a_hint_left_open_is_closed_first() {
    let mut game = FakeGame::new(10, 12);
    game.shown = Shown::List;
    game.locks.open_hint();
    let pieces = [piece(&game, 0, 3)];
    dress(&mut game, 6, &pieces).unwrap();
    assert_eq!(game.locks.hinted(), (1, 1, 0));
    assert_eq!(game.keys[0], Key::Back);
}

#[test]
fn a_hint_long_after_the_reply_leaves_no_lock_changed_unsaid() {
    let first = piece_guid(0, 3);
    for click in 0..7 {
        for tenths in 4..100 {
            let mut game = FakeGame::new(10, 12);
            game.locks.star(first);
            game.locks.faults.hints = vec![(click, Duration::from_millis(tenths * 100))];
            let pieces = [piece(&game, 0, 3), piece(&game, 2, 7)];
            let ended = dress(&mut game, 6, &pieces);
            let locked = |guid: u64| game.locks.locked.get(&guid) == Some(&true);
            let as_was = game.locks.starred.contains(&first)
                && locked(first)
                && !locked(WEAPON + 6)
                && !locked(pieces[1].guid);
            let told = ended.is_err_and(|failed| failed.changed != Changed::Nothing);
            assert!(as_was || told, "{click} {tenths}");
        }
    }
}

/// The character's card, then a piece's cell, each with a lock clicked to
/// tell what is picked.
#[test]
fn a_lock_clicked_to_tell_what_is_picked_ends_as_it_was_or_with_a_hint() {
    let weapon = Changed::Known(WEAPON + 6);
    let artifact = Changed::Known(piece_guid(0, 3));
    let of = Faults::default;
    let no_reply = Failure::NoReply;
    let user = Failure::Stopped(Stop::User);
    #[rustfmt::skip]
    let cases = [
        (Faults { missed: vec![0], ..of() }, None),
        (Faults { missed: vec![3], ..of() }, None),
        (Faults { unread: vec![1], ..of() }, None),
        (Faults { late: vec![(2, Duration::from_secs(8))], ..of() }, None),
        (Faults { unread: vec![0], ..of() }, Some((no_reply.clone(), weapon))),
        (Faults { missed: vec![0, 1], ..of() }, Some((no_reply.clone(), Changed::Unknown))),
        (Faults { unread: vec![2, 3], ..of() }, Some((no_reply, Changed::Unknown))),
        (Faults { stop_after: Some(0), ..of() }, Some((user.clone(), Changed::Unknown))),
        (Faults { stop_after: Some(1), ..of() }, Some((user.clone(), weapon))),
        (Faults { stop_after: Some(3), ..of() }, Some((user, artifact))),
    ];
    for (case, (faults, ends)) in cases.into_iter().enumerate() {
        let mut game = FakeGame::new(10, 12);
        game.locks.locked.insert(WEAPON + 6, true);
        game.locks.faults = faults;
        let pieces = [piece(&game, 0, 3)];
        let ended = dress(&mut game, 6, &pieces).err();
        let goes_on = ends.is_none();
        assert_eq!(
            ended.map(|failed| (failed.failure, failed.changed)),
            ends,
            "case {case}"
        );
        if goes_on {
            assert!(game.locks.locked[&(WEAPON + 6)], "case {case}");
            assert!(!game.locks.locked[&piece_guid(0, 3)], "case {case}");
            assert_eq!(game.worn_by(piece_guid(0, 3)), Some(6), "case {case}");
        }
    }
}
