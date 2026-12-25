// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Where the game's controls are, as fractions of its client area, read off
//! the game at 1920 × 1080: the same on any 16:9 window.

/// The bag's artifact grid and the lock in the details beside it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Bag {
    pub columns: u32,
    /// The middle of the top left cell, with the list at its top.
    pub first: (f64, f64),
    /// From one cell's middle to the next one's, across and down.
    pub step: (f64, f64),
    pub lock: (f64, f64),
    /// The star right of the lock.
    pub star: (f64, f64),
    /// How much lower both are for a piece made with a Sanctifying Elixir,
    /// whose details have a line more above them.
    pub crafted_down: f64,
    /// How far one wheel notch scrolls the list. The game takes every notch,
    /// however fast they come, and one at a time whatever the wheel's delta.
    pub notch: f64,
    /// Heights between which a cell's middle is on the cell in view.
    pub view: (f64, f64),
    /// The height of the last row's middle with the list at its end.
    pub end: f64,
    pub bar: Bar,
    /// The bag's artifact tab, in the row of tabs at its top.
    pub tab: (f64, f64),
    /// The "show 5-star artifacts in order of acquisition" switch.
    pub in_order: (f64, f64),
}

/// The scrollbar beside the grid.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Bar {
    /// Down its middle.
    pub x: f64,
    /// The thumb's top with the list at its top.
    pub top: f64,
    /// The thumb's bottom with the list at its end.
    pub bottom: f64,
}

/// The buttons in the details of the piece picked.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Buttons {
    pub lock: (f64, f64),
    pub star: (f64, f64),
}

impl Bag {
    /// The buttons of a piece, `crafted` with a Sanctifying Elixir or not.
    pub fn buttons(&self, crafted: bool) -> Buttons {
        let down = if crafted { self.crafted_down } else { 0.0 };
        Buttons {
            lock: (self.lock.0, self.lock.1 + down),
            star: (self.star.0, self.star.1 + down),
        }
    }

    /// The middle of the cell at `row`, `column` of the list, with the list
    /// scrolled down by `scroll`.
    pub fn at(&self, row: i64, column: i64, scroll: f64) -> (f64, f64) {
        #[expect(
            clippy::cast_precision_loss,
            reason = "rows of a bag are a few hundred"
        )]
        let (row, column) = (row as f64, column as f64);
        (
            self.first.0 + column * self.step.0,
            self.first.1 + row * self.step.1 - scroll,
        )
    }

    /// How far the list scrolls down at most, with `rows` rows.
    pub fn max_scroll(&self, rows: i64) -> f64 {
        #[expect(
            clippy::cast_precision_loss,
            reason = "rows of a bag are a few hundred"
        )]
        let last = (rows - 1) as f64;
        (last * self.step.1 - (self.end - self.first.1)).max(0.0)
    }

    pub const SIXTEEN_NINE: Self = Self {
        columns: 8,
        first: (0.0932, 0.226),
        step: (0.0762, 175.2 / 1080.0),
        lock: (0.8833, 0.4093),
        star: (0.9135, 0.4093),
        crafted_down: 38.4 / 1080.0,
        notch: 18.0 / 1080.0,
        view: (0.2, 0.82),
        end: 0.7332,
        bar: Bar {
            x: 1288.0 / 1920.0,
            top: 179.0 / 1080.0,
            bottom: 919.0 / 1080.0,
        },
        tab: (672.0 / 1920.0, 47.0 / 1080.0),
        in_order: (1236.0 / 1920.0, 142.0 / 1080.0),
    };

    #[cfg(test)]
    pub const TEST: Self = Self {
        columns: 8,
        first: (0.1, 0.2),
        step: (0.05, 0.12),
        lock: (0.9, 0.5),
        star: (0.93, 0.5),
        crafted_down: 0.04,
        notch: 0.017,
        view: (0.18, 0.6),
        end: 0.56,
        bar: Bar {
            x: 0.95,
            top: 0.18,
            bottom: 0.6,
        },
        tab: (0.35, 0.04),
        in_order: (0.64, 0.13),
    };
}

/// "Confirm" in the dialog with that one button (see `Game::hint`), and the
/// box of its "Don't show again".
pub const HINT_CONFIRM: (f64, f64) = at(960.0, 757.0);
pub const HINT_BOX: (f64, f64) = at(896.0, 629.0);

/// The character screen, its grid of characters with its filter, and its
/// artifact list for one slot with its sort.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Wardrobe {
    /// The menu's "Weapon" and "Artifacts" entries at the left.
    pub weapon_page: (f64, f64),
    pub artifact_page: (f64, f64),
    /// The button that opens the grid, at the bottom left.
    pub grid: (f64, f64),
    /// The grid's "Clear" for the filters on, its filter button, and the
    /// filter's choices: the elements Pyro, Hydro, Dendro, Electro, Anemo,
    /// Cryo and Geo, the weapon types sword, claymore, bow, polearm and
    /// catalyst, and its "Confirm".
    pub clear: (f64, f64),
    pub filter: (f64, f64),
    pub elements: [(f64, f64); 7],
    pub weapon_types: [(f64, f64); 5],
    pub filter_confirm: (f64, f64),
    /// The middle of the grid's first card and from one card to the next.
    pub card_first: (f64, f64),
    pub card_step: (f64, f64),
    pub card_columns: usize,
    /// The rows of cards in view.
    pub card_rows: usize,
    /// The lock of the weapon the card picked wields, beside the grid.
    pub grid_lock: (f64, f64),
    /// The list's tabs at its top, flower to circlet.
    pub slots: [(f64, f64); 5],
    pub columns: u32,
    /// The rows in view at once.
    pub rows: u32,
    /// The middle of the top left cell, with the list at its top.
    pub first: (f64, f64),
    /// From one cell's middle to the next one's, across and down.
    pub step: (f64, f64),
    /// The lock in the details beside the list.
    pub piece_lock: (f64, f64),
    /// The star right of it.
    pub piece_star: (f64, f64),
    /// How far one wheel notch scrolls the list.
    pub notch: f64,
    /// The switch that turns the list's set filter on and off.
    pub set_filter: (f64, f64),
    /// The list's sort button, and the sort panel's "Reset" and "Confirm".
    pub sort: (f64, f64),
    pub sort_reset: (f64, f64),
    pub sort_confirm: (f64, f64),
    /// "Confirm" in the dialog asking whether to take a piece off another
    /// character.
    pub confirm: (f64, f64),
}

const fn at(x: f64, y: f64) -> (f64, f64) {
    (x / 1920.0, y / 1080.0)
}

impl Wardrobe {
    /// The middle of the grid's card `card`, row by row.
    pub fn card(&self, card: usize) -> (f64, f64) {
        let row = u32::try_from(card / self.card_columns).unwrap_or(u32::MAX);
        let column = u32::try_from(card % self.card_columns).unwrap_or(u32::MAX);
        (
            self.card_first.0 + f64::from(column) * self.card_step.0,
            self.card_first.1 + f64::from(row) * self.card_step.1,
        )
    }

    pub const SIXTEEN_NINE: Self = Self {
        weapon_page: at(175.0, 223.0),
        artifact_page: at(191.0, 292.0),
        grid: at(77.0, 1009.0),
        clear: at(631.0, 938.0),
        filter: at(72.0, 1008.0),
        elements: [
            at(196.0, 200.0),
            at(523.0, 200.0),
            at(196.0, 287.0),
            at(523.0, 287.0),
            at(196.0, 373.0),
            at(523.0, 373.0),
            at(196.0, 459.0),
        ],
        weapon_types: [
            at(196.0, 610.0),
            at(523.0, 610.0),
            at(196.0, 696.0),
            at(523.0, 696.0),
            at(196.0, 782.0),
        ],
        filter_confirm: at(376.0, 1019.0),
        card_first: at(102.0, 179.0),
        card_step: at(128.8, 160.0),
        card_columns: 5,
        card_rows: 5,
        grid_lock: at(1850.0, 200.0),
        slots: [
            at(91.0, 48.0),
            at(204.0, 48.0),
            at(312.0, 48.0),
            at(422.0, 48.0),
            at(532.0, 48.0),
        ],
        columns: 4,
        rows: 5,
        first: at(99.0, 199.0),
        step: at(141.7, 168.0),
        piece_lock: at(1805.0, 188.0),
        piece_star: at(1853.0, 188.0),
        notch: 18.0 / 1080.0,
        set_filter: at(77.0, 1009.0),
        sort: at(569.0, 1009.0),
        sort_reset: at(162.0, 1019.0),
        sort_confirm: at(477.0, 1019.0),
        confirm: at(1179.0, 757.0),
    };

    #[cfg(test)]
    pub const TEST: Self = Self {
        weapon_page: (0.09, 0.2),
        artifact_page: (0.1, 0.27),
        grid: (0.04, 0.93),
        clear: (0.33, 0.87),
        filter: (0.03, 0.94),
        elements: [
            (0.11, 0.2),
            (0.12, 0.2),
            (0.13, 0.2),
            (0.14, 0.2),
            (0.15, 0.2),
            (0.16, 0.2),
            (0.17, 0.2),
        ],
        weapon_types: [
            (0.11, 0.5),
            (0.12, 0.5),
            (0.13, 0.5),
            (0.14, 0.5),
            (0.15, 0.5),
        ],
        filter_confirm: (0.2, 0.95),
        card_first: (0.05, 0.16),
        card_step: (0.06, 0.15),
        card_columns: 5,
        card_rows: 5,
        grid_lock: (0.96, 0.18),
        slots: [
            (0.05, 0.04),
            (0.1, 0.04),
            (0.15, 0.04),
            (0.2, 0.04),
            (0.25, 0.04),
        ],
        columns: 4,
        rows: 5,
        first: (0.05, 0.2),
        step: (0.07, 0.15),
        piece_lock: (0.94, 0.17),
        piece_star: (0.98, 0.17),
        notch: 0.03,
        set_filter: (0.05, 0.94),
        sort: (0.3, 0.94),
        sort_reset: (0.08, 0.95),
        sort_confirm: (0.25, 0.95),
        confirm: (0.6, 0.7),
    };
}
