// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! What the game shows. Around the bag that is told by the shapes of a few
//! small pictures: a dialog, the bag's artifact tab picked or not, the world,
//! the menu Esc opens over it, and the "show 5-star artifacts in order of
//! acquisition" switch; and where the scrollbar's thumb is. Whether the
//! character screen is open, its artifact list or a dialog over it, is read
//! off a few pixels, whose colours and places are the game's at 1920 × 1080.
//! So is, by how two colours differ, whether the piece picked in the bag was
//! made with a Sanctifying Elixir, which moves its lock and star.

use super::layout::Bar;
use super::shape::{MATCH, Shape, at, luminance};
use crate::win::screen::Frame;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Shown {
    /// A dialog, whatever is under it.
    Dialog,
    /// The bag's artifacts.
    Artifacts,
    /// The bag on another tab.
    OtherTab,
    World,
    /// Paimon's menu, which Esc opens over the world.
    Menu,
    Unknown,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Screen {
    pub shown: Shown,
    /// "Show 5-star artifacts in order of acquisition" is on.
    pub in_order: bool,
    /// The thumb's top and bottom, as fractions of the height.
    pub thumb: Option<(f64, f64)>,
}

/// The pictures the screens around the bag are told by.
pub struct Shapes {
    /// The left end of the "Cancel" button.
    pub dialog: Shape,
    /// The bag's artifact tab, picked and not.
    pub tab: Shape,
    pub tab_off: Shape,
    /// The bag's and the characters' icons at the top right. Not Paimon's at
    /// the top left, which can wear an ornament.
    pub world: Shape,
    /// The icon that quits the game, at the bottom left.
    pub menu: Shape,
    /// The switch, on and off.
    pub in_order: Shape,
    pub in_order_off: Shape,
}

impl Shapes {
    /// Cut from the game's window at 2560 × 1440.
    pub const GAME: Self = Self {
        dialog: Shape {
            at: (564.0, 789.0),
            cell: 2.0,
            rows: include_str!("templates/dialog.txt"),
        },
        tab: Shape {
            at: (640.0, 16.0),
            cell: 2.0,
            rows: include_str!("templates/tab.txt"),
        },
        tab_off: Shape {
            at: (640.0, 16.0),
            cell: 2.0,
            rows: include_str!("templates/tab_off.txt"),
        },
        world: Shape {
            at: (1736.0, 18.0),
            cell: 2.0,
            rows: include_str!("templates/world.txt"),
        },
        menu: Shape {
            at: (16.0, 996.0),
            cell: 2.0,
            rows: include_str!("templates/menu.txt"),
        },
        in_order: Shape {
            at: (1196.0, 116.0),
            cell: 2.0,
            rows: include_str!("templates/in_order.txt"),
        },
        in_order_off: Shape {
            at: (1196.0, 116.0),
            cell: 2.0,
            rows: include_str!("templates/in_order_off.txt"),
        },
    };

    fn scores(&self, frame: &Frame) -> Scores {
        Scores {
            dialog: self.dialog.score(frame),
            tab: self.tab.score(frame),
            tab_off: self.tab_off.score(frame),
            world: self.world.score(frame),
            menu: self.menu.score(frame),
            in_order: self.in_order.score(frame),
            in_order_off: self.in_order_off.score(frame),
        }
    }
}

/// How well each picture matches.
#[derive(Clone, Copy, Debug)]
pub struct Scores {
    dialog: f64,
    tab: f64,
    tab_off: f64,
    world: f64,
    menu: f64,
    in_order: f64,
    in_order_off: f64,
}

/// How far each channel may be from the colour read off the game.
const TOLERANCE: u32 = 16;

struct Mark {
    at: (f64, f64),
    color: u32,
}

const fn mark(x: f64, y: f64, color: u32) -> Mark {
    Mark {
        at: (x / 1920.0, y / 1080.0),
        color,
    }
}

/// Where the log takes the bag's colours, at 1920 × 1080: its icon, its
/// close button, the artifact tab and the switch.
const LOGGED: [(f64, f64); 11] = [
    (76.0, 47.0),
    (60.0, 40.0),
    (1822.0, 47.0),
    (1864.0, 47.0),
    (645.0, 47.0),
    (700.0, 47.0),
    (672.0, 92.0),
    (1256.0, 147.0),
    (1260.0, 137.0),
    (1260.0, 145.0),
    (1210.0, 137.0),
];

/// How much brighter the thumb is than the bar beside it.
const THUMB_CONTRAST: f64 = 40.0;
/// From the bar's middle to beside the thumb, at 1080 high.
const BESIDE: f64 = 6.0;
/// The lengths a thumb can have at 1080 high: it is some 30.
const THUMB_LENGTH: (f64, f64) = (20.0, 60.0);

pub fn read(frame: &Frame, bar: &Bar, shapes: &Shapes) -> (Screen, Scores) {
    let scores = shapes.scores(frame);
    // The dialog first: the bag it dims keeps its shapes.
    let shown = if scores.dialog >= MATCH {
        Shown::Dialog
    } else if scores.tab.max(scores.tab_off) >= MATCH {
        if scores.tab > scores.tab_off {
            Shown::Artifacts
        } else {
            Shown::OtherTab
        }
    } else if scores.menu >= MATCH {
        Shown::Menu
    } else if scores.world >= MATCH {
        Shown::World
    } else {
        Shown::Unknown
    };
    let screen = Screen {
        shown,
        in_order: scores.in_order >= MATCH && scores.in_order > scores.in_order_off,
        thumb: thumb(frame, bar),
    };
    (screen, scores)
}

/// The bag's colours, for the log when the screen is not the one expected.
pub fn seen(frame: &Frame) -> String {
    colors(frame, LOGGED.iter().map(|(x, y)| (x / 1920.0, y / 1080.0)))
}

fn colors(frame: &Frame, places: impl Iterator<Item = (f64, f64)>) -> String {
    places
        .map(|at| pixel(frame, at).map_or_else(|| "-".to_owned(), |c| format!("{c:06X}")))
        .collect::<Vec<_>>()
        .join(" ")
}

#[expect(
    clippy::cast_possible_truncation,
    reason = "a point inside the frame, a few thousand pixels at most"
)]
fn pixel(frame: &Frame, (x, y): (f64, f64)) -> Option<u32> {
    let x = (x * f64::from(frame.width)).round() as i32;
    let y = (y * f64::from(frame.height)).round() as i32;
    at(frame, x, y)
}

fn near(a: u32, b: u32, tolerance: u32) -> bool {
    [0, 8, 16].iter().all(|shift| {
        let (a, b) = ((a >> shift) & 0xFF, (b >> shift) & 0xFF);
        a.abs_diff(b) <= tolerance
    })
}

/// The longest run down the bar that is brighter than either side of it,
/// when it is as long as a thumb.
#[expect(
    clippy::cast_possible_truncation,
    reason = "points inside the frame, a few thousand pixels at most"
)]
fn thumb(frame: &Frame, bar: &Bar) -> Option<(f64, f64)> {
    let height = f64::from(frame.height);
    let scale = height / 1080.0;
    let x = (bar.x * f64::from(frame.width)).round() as i32;
    let beside = ((BESIDE * scale).round() as i32).max(1);
    let from = ((bar.top - 0.01) * height).round() as i32;
    let to = ((bar.bottom + 0.01) * height).round() as i32;
    let lit = |y: i32| {
        let side = |x: i32| at(frame, x, y).map_or(f64::MAX, luminance);
        at(frame, x, y).is_some_and(|middle| {
            luminance(middle) >= side(x - beside).max(side(x + beside)) + THUMB_CONTRAST
        })
    };
    let mut best: Option<(i32, i32)> = None;
    let mut start = None;
    for y in from..=to + 1 {
        match (lit(y) && y <= to, start) {
            (true, None) => start = Some(y),
            (false, Some(first)) => {
                if best.is_none_or(|(top, bottom)| y - first > bottom - top + 1) {
                    best = Some((first, y - 1));
                }
                start = None;
            }
            _ => {}
        }
    }
    let (top, bottom) = best?;
    let length = f64::from(bottom - top + 1) / scale;
    (THUMB_LENGTH.0..=THUMB_LENGTH.1)
        .contains(&length)
        .then(|| (f64::from(top) / height, f64::from(bottom) / height))
}

/// What the character screen shows, read like [`Screen`].
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Panels {
    /// The character screen, on any page.
    pub characters: bool,
    /// The artifact list of one slot, opened from the character screen.
    pub list: bool,
    /// A dialog with two buttons, as the one asking whether to take a piece
    /// off another character.
    pub dialog: bool,
    /// The list's button says "Take off": the character wears the piece
    /// picked, and R would take it off. Otherwise it says "Replace" or, on a
    /// slot the character has nothing in, "Equip", and R puts the piece on.
    pub take_off: bool,
    /// The character screen's grid of characters.
    pub grid: bool,
    /// The grid's filter panel.
    pub filter: bool,
    /// The artifact list's sort panel.
    pub sort: bool,
    /// The list shows only the sets picked in its filter.
    pub set_filter: bool,
    /// The list's tab picked, flower to circlet as 0 to 4.
    pub slot: Option<usize>,
}

impl Panels {
    /// Something opened from the character screen, which Esc steps back
    /// from.
    pub fn inner(&self) -> bool {
        self.list || self.dialog || self.grid || self.filter || self.sort
    }
}

/// The key hints Q, E, W and S, white boxes.
const CHARACTERS: [Mark; 4] = [
    mark(482.0, 38.0, 0xFF_FFFF),
    mark(1416.0, 38.0, 0xFF_FFFF),
    mark(67.0, 138.0, 0xFF_FFFF),
    mark(67.0, 186.0, 0xFF_FFFF),
];

/// The list's key hints Q and E, and its set filter's light bar, beside the
/// words: at its left end it has a switch once sets are picked.
const LIST: [Mark; 4] = [
    mark(22.0, 38.0, 0xFF_FFFF),
    mark(583.0, 38.0, 0xFF_FFFF),
    mark(440.0, 1009.0, 0xED_E5D7),
    mark(480.0, 1009.0, 0xED_E5D7),
];

/// The dialog's light paper and its two dark buttons.
const DIALOG: [Mark; 4] = [
    mark(700.0, 330.0, 0xE5_E2DA),
    mark(1250.0, 650.0, 0xE5_E1DC),
    mark(640.0, 757.0, 0x4A_5367),
    mark(1260.0, 757.0, 0x4A_5367),
];

/// The same paper with one dark button in the middle: paper where the two
/// buttons would be, and the button beside its word.
const HINT: [Mark; 6] = [
    mark(700.0, 330.0, 0xE5_E2DA),
    mark(1250.0, 650.0, 0xE5_E1DC),
    mark(640.0, 757.0, 0xE5_E2DA),
    mark(1260.0, 757.0, 0xE5_E2DA),
    mark(870.0, 757.0, 0x4A_5367),
    mark(1080.0, 757.0, 0x4A_5367),
];

/// The box of "Don't show again", light inside until it is ticked: the points
/// looked at from its middle outwards, and where its dark outline is left and
/// right of them. Without the outline there is no box: the paper around is
/// nearly as light as its inside.
const BOX: (f64, f64) = (896.0, 629.0);
const BOX_LIGHT: u32 = 0xEC_E5D7;
const BOX_POINTS: [f64; 5] = [-12.0, -6.0, 0.0, 6.0, 12.0];
const BOX_SIDES: [(i32, i32); 2] = [(-25, -16), (16, 25)];
/// How much darker the outline is than the inside, by luminance.
const BOX_CONTRAST: f64 = 30.0;

/// The grid's sort bar and its order button, light.
const GRID: [Mark; 3] = [
    mark(300.0, 1008.0, 0xED_E5D7),
    mark(540.0, 1008.0, 0xED_E5D7),
    mark(648.0, 995.0, 0xEE_E6DA),
];

/// The filter panel's "Confirm" bar and its dark top.
const FILTER: [Mark; 4] = [
    mark(150.0, 1019.0, 0xED_E5D7),
    mark(600.0, 1019.0, 0xED_E5D7),
    mark(376.0, 1035.0, 0xED_E5D7),
    mark(300.0, 90.0, 0x25_303F),
];

/// The sort panel's "Reset" and "Confirm" buttons and its dark top.
const SORT: [Mark; 5] = [
    mark(100.0, 1019.0, 0xED_E5D7),
    mark(420.0, 1019.0, 0xED_E5D7),
    mark(540.0, 1019.0, 0xED_E5D7),
    mark(300.0, 90.0, 0x25_303F),
    mark(620.0, 48.0, 0x25_313E),
];

/// A word on the list's button, as points of its strokes and of the paper
/// between them.
struct Word {
    strokes: [(f64, f64); 3],
    paper: [(f64, f64); 2],
}

const TAKE_OFF: Word = Word {
    strokes: [(1566.0, 999.0), (1568.0, 999.0), (1538.0, 1001.0)],
    paper: [(1562.0, 1001.0), (1576.0, 1001.0)],
};

/// The gold of the set filter's switch, between its two funnels: without sets
/// picked there is no switch.
const SWITCH: [Mark; 2] = [mark(77.0, 994.0, 0xDC_BF8C), mark(77.0, 1023.0, 0xDC_BF8C)];

/// The switch's left funnel, dark on a light knob while the filter is on and
/// light on gold while it is off.
const SET_FILTER: Shape = Shape {
    at: (42.0, 994.0),
    cell: 2.0,
    rows: include_str!("templates/set_filter.txt"),
};

/// The list's tabs, by the middle of each: the one picked has a light disc
/// behind its icon, read above and below the icon.
const TABS: [f64; 5] = [91.0, 204.0, 312.0, 422.0, 532.0];
const TAB_DISC: [f64; 2] = [24.0, 73.0];
const DISC: u32 = 0xED_E5D7;

/// The bag's details of a piece made with a Sanctifying Elixir have a lilac
/// line above the row with the lock, where others have only paper. Heights in
/// that line and in the paper under it, and places across the details with no
/// words or buttons at either height.
const CRAFTED_LINE: f64 = 412.0;
const DETAILS_PAPER: f64 = 470.0;
const DETAILS_BARE: [f64; 3] = [1560.0, 1724.0, 1788.0];
/// How much bluer than the paper the line is, by blue over green: 1.4 times.
const LILAC: f64 = 1.2;
/// How far off 1 that may be on paper.
const SAME: f64 = 0.08;
/// Both are lighter than this, by luminance.
const DETAILS_LIGHT: f64 = 110.0;

/// Strokes are darker, the paper lighter, by luminance.
const STROKE: f64 = 120.0;
const PAPER: f64 = 180.0;

fn shows(frame: &Frame, marks: &[Mark]) -> bool {
    marks
        .iter()
        .all(|mark| pixel(frame, mark.at).is_some_and(|color| near(color, mark.color, TOLERANCE)))
}

/// A dialog with only a "Confirm" button, which explains something.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Hint {
    /// It has a box "Don't show again", not ticked.
    pub unticked: bool,
}

/// The hint open over the bag or the artifact list, if one is.
pub fn read_hint(frame: &Frame) -> Option<Hint> {
    let lit = |dx: f64, dy: f64| {
        pixel(frame, ((BOX.0 + dx) / 1920.0, (BOX.1 + dy) / 1080.0)).map_or(0.0, luminance)
    };
    let light = BOX_POINTS.iter().all(|dy| {
        BOX_POINTS
            .iter()
            .all(|dx| shows(frame, &[mark(BOX.0 + dx, BOX.1 + dy, BOX_LIGHT)]))
    });
    let outlined = BOX_SIDES.iter().all(|(from, to)| {
        (*from..=*to).any(|dx| lit(f64::from(dx), 0.0) <= luminance(BOX_LIGHT) - BOX_CONTRAST)
    });
    shows(frame, &HINT).then_some(Hint {
        unticked: light && outlined,
    })
}

/// Whether the bag's details show a piece made with a Sanctifying Elixir;
/// none when they show no piece. Only how the line's colour differs from the
/// paper's counts, as a filter may tint both.
pub fn read_crafted(frame: &Frame) -> Option<bool> {
    let blue = |x: f64, y: f64| {
        let color = pixel(frame, (x / 1920.0, y / 1080.0))?;
        let channel = |shift: u32| f64::from((color >> shift) & 0xFF);
        (luminance(color) >= DETAILS_LIGHT).then(|| channel(0) / channel(8))
    };
    let bluer = DETAILS_BARE.map(|x| Some(blue(x, CRAFTED_LINE)? / blue(x, DETAILS_PAPER)?));
    let all = |is: fn(f64) -> bool| bluer.iter().all(|by| by.is_some_and(is));
    if all(|by| (by - 1.0).abs() <= SAME) {
        Some(false)
    } else if all(|by| by >= LILAC) {
        Some(true)
    } else {
        None
    }
}

/// The colours [`read_crafted`] goes by, for the log.
pub fn seen_details(frame: &Frame) -> String {
    let at = |y: f64| DETAILS_BARE.map(|x| (x / 1920.0, y / 1080.0));
    colors(frame, at(CRAFTED_LINE).into_iter().chain(at(DETAILS_PAPER)))
}

pub fn read_panels(frame: &Frame) -> Panels {
    let shows = |marks: &[Mark]| shows(frame, marks);
    let lit = |(x, y): (f64, f64)| pixel(frame, (x / 1920.0, y / 1080.0)).map(luminance);
    let says = |word: &Word| {
        word.strokes
            .iter()
            .all(|at| lit(*at).is_some_and(|l| l < STROKE))
            && word
                .paper
                .iter()
                .all(|at| lit(*at).is_some_and(|l| l > PAPER))
    };
    let list = shows(&LIST);
    let filter = shows(&FILTER);
    Panels {
        characters: shows(&CHARACTERS),
        list,
        dialog: shows(&DIALOG),
        take_off: list && says(&TAKE_OFF),
        grid: shows(&GRID) && !filter,
        filter,
        sort: shows(&SORT),
        set_filter: list && shows(&SWITCH) && SET_FILTER.score(frame) >= MATCH,
        slot: TABS
            .iter()
            .position(|x| shows(&TAB_DISC.map(|y| mark(*x, y, DISC)))),
    }
}

/// The colours at the marks, for the log.
pub fn seen_panels(frame: &Frame) -> String {
    let marks = CHARACTERS
        .iter()
        .chain(&LIST)
        .chain(&DIALOG)
        .chain(&HINT)
        .chain(&GRID)
        .chain(&FILTER)
        .chain(&SORT);
    colors(frame, marks.map(|mark| mark.at))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ingame::layout::Bag;

    const DARK: u32 = 0x35_3D4F;

    fn frame(width: i32, height: i32) -> Frame {
        Frame {
            width,
            height,
            pixels: vec![DARK; usize::try_from(width * height).unwrap()],
        }
    }

    fn paint(frame: &mut Frame, x: i32, y: i32, color: u32) {
        let index = usize::try_from(y * frame.width + x).unwrap();
        frame.pixels[index] = color;
    }

    /// Paints each mark as a small square, as the game draws it.
    fn paint_marks(frame: &mut Frame, marks: &[Mark]) {
        for mark in marks {
            #[expect(clippy::cast_possible_truncation, reason = "a test frame")]
            let (x, y) = (
                (mark.at.0 * f64::from(frame.width)).round() as i32,
                (mark.at.1 * f64::from(frame.height)).round() as i32,
            );
            for dy in -2..=2 {
                for dx in -2..=2 {
                    paint(frame, x + dx, y + dy, mark.color);
                }
            }
        }
    }

    const GAME: Shapes = Shapes::GAME;

    /// 16:9 windows, give or take a pixel's rounding.
    const SIZES: [(i32, i32); 6] = [
        (1920, 1080),
        (2560, 1440),
        (1600, 900),
        (3840, 2160),
        (1366, 768),
        (1280, 720),
    ];
    const LIGHT: u32 = 0xEC_E5D8;

    fn mix(dark: u32, light: u32, part: f64) -> u32 {
        [0, 8, 16].iter().fold(0, |color, shift| {
            let channel = |c: u32| f64::from((c >> shift) & 0xFF);
            #[expect(
                clippy::cast_possible_truncation,
                clippy::cast_sign_loss,
                reason = "between two channels"
            )]
            let mixed = (channel(dark) * (1.0 - part) + channel(light) * part).round() as u32;
            color | mixed << shift
        })
    }

    /// Draws the picture, moved by `by` pixels at 1080 high, with the blended
    /// edges its cells get at the window's size.
    fn draw(frame: &mut Frame, shape: &Shape, by: (f64, f64), (dark, light): (u32, u32)) {
        const PARTS: i32 = 4;
        let scale = f64::from(frame.height) / 1080.0;
        let start = (shape.at.0 + by.0, shape.at.1 + by.1);
        let cells = |count: usize| f64::from(u32::try_from(count).unwrap()) * shape.cell;
        let rows: Vec<_> = shape.rows.lines().collect();
        let size = (cells(rows[0].len()), cells(rows.len()));
        #[expect(clippy::cast_possible_truncation, reason = "a test frame")]
        let pixels = |from: f64, size: f64| {
            (from * scale).floor() as i32..((from + size) * scale).ceil() as i32
        };
        #[expect(
            clippy::cast_possible_truncation,
            clippy::cast_sign_loss,
            reason = "a cell of a test picture"
        )]
        let is_light = |x: f64, y: f64| {
            let (column, row) = ((x - start.0) / shape.cell, (y - start.1) / shape.cell);
            column >= 0.0
                && row >= 0.0
                && rows
                    .get(row as usize)
                    .and_then(|cells| cells.as_bytes().get(column as usize))
                    == Some(&b'#')
        };
        for y in pixels(start.1, size.1) {
            for x in pixels(start.0, size.0) {
                let part = |at: i32, n: i32| {
                    (f64::from(at) + (f64::from(n) + 0.5) / f64::from(PARTS)) / scale
                };
                let light_parts = (0..PARTS * PARTS)
                    .filter(|n| is_light(part(x, n % PARTS), part(y, n / PARTS)))
                    .count();
                let share =
                    f64::from(u32::try_from(light_parts).unwrap()) / f64::from(PARTS * PARTS);
                paint(frame, x, y, mix(dark, light, share));
            }
        }
    }

    fn draw_all(size: (i32, i32), shapes: &[&Shape]) -> Frame {
        let mut shown = frame(size.0, size.1);
        for shape in shapes {
            draw(&mut shown, shape, (0.0, 0.0), (DARK, LIGHT));
        }
        shown
    }

    /// Every channel times its factor.
    fn tint(frame: &mut Frame, factors: [f64; 3]) {
        for pixel in &mut frame.pixels {
            *pixel = factors
                .iter()
                .zip([16, 8, 0])
                .fold(0, |color, (factor, shift)| {
                    #[expect(
                        clippy::cast_possible_truncation,
                        clippy::cast_sign_loss,
                        reason = "a channel made darker"
                    )]
                    let channel = (f64::from((*pixel >> shift) & 0xFF) * factor) as u32;
                    color | channel << shift
                });
        }
    }

    fn look(frame: &Frame) -> Screen {
        read(frame, &Bag::SIXTEEN_NINE.bar, &GAME).0
    }

    fn paint_thumb(frame: &mut Frame, x: i32, rows: std::ops::RangeInclusive<i32>) {
        for y in rows {
            for dx in -2..=2 {
                paint(frame, x + dx, y, 0xBC_B8B3);
            }
        }
    }

    #[test]
    fn each_screen_is_told_at_any_size() {
        for size in SIZES {
            let artifacts = look(&draw_all(size, &[&GAME.tab, &GAME.in_order]));
            assert_eq!(artifacts.shown, Shown::Artifacts, "{size:?}");
            assert!(artifacts.in_order, "{size:?}");
            let unordered = look(&draw_all(size, &[&GAME.tab, &GAME.in_order_off]));
            assert_eq!(unordered.shown, Shown::Artifacts, "{size:?}");
            assert!(!unordered.in_order, "{size:?}");
            let other = look(&draw_all(size, &[&GAME.tab_off]));
            assert_eq!(
                (other.shown, other.in_order),
                (Shown::OtherTab, false),
                "{size:?}"
            );
            let world = look(&draw_all(size, &[&GAME.world]));
            assert_eq!(world.shown, Shown::World, "{size:?}");
            let menu = look(&draw_all(size, &[&GAME.menu]));
            assert_eq!(menu.shown, Shown::Menu, "{size:?}");
        }
    }

    #[test]
    fn a_dimmed_or_tinted_bag_is_told_by_its_shapes() {
        for factors in [[0.78, 0.78, 0.78], [1.0, 0.8, 0.6], [0.6, 0.8, 1.0]] {
            for size in SIZES {
                let mut shown = draw_all(size, &[&GAME.tab, &GAME.in_order]);
                tint(&mut shown, factors);
                let screen = look(&shown);
                assert_eq!(screen.shown, Shown::Artifacts, "{size:?}");
                assert!(screen.in_order, "{size:?}");
            }
        }
    }

    #[test]
    fn a_dialog_over_the_bag_is_told_before_it() {
        for size in SIZES {
            let mut shown = draw_all(size, &[&GAME.tab, &GAME.in_order]);
            tint(&mut shown, [0.89, 0.89, 0.89]);
            draw(&mut shown, &GAME.dialog, (0.0, 0.0), (DARK, LIGHT));
            assert_eq!(look(&shown).shown, Shown::Dialog, "{size:?}");
        }
    }

    #[test]
    fn other_pictures_and_flat_areas_are_none_of_the_screens() {
        let stripes = Shape {
            rows: concat!(
                "############\n",
                "............\n",
                "############\n",
                "............\n",
            ),
            ..GAME.tab
        };
        let ring = Shape {
            rows: concat!(
                "############\n",
                "#..........#\n",
                "#.########.#\n",
                "#.#......#.#\n",
                "#.#.####.#.#\n",
                "#.#.#..#.#.#\n",
                "#.#.#..#.#.#\n",
                "#.#.####.#.#\n",
                "#.#......#.#\n",
                "#.########.#\n",
                "#..........#\n",
                "############\n",
            ),
            ..GAME.tab
        };
        for size in SIZES {
            // The world's picture where the bag has its tab, too.
            let moved = Shape {
                rows: GAME.world.rows,
                ..GAME.tab
            };
            for other in [&stripes, &ring, &moved] {
                assert_eq!(
                    look(&draw_all(size, &[other])).shown,
                    Shown::Unknown,
                    "{size:?}"
                );
            }
            let mut flat = frame(size.0, size.1);
            assert_eq!(look(&flat).shown, Shown::Unknown);
            flat.pixels.fill(LIGHT);
            let screen = look(&flat);
            assert_eq!((screen.shown, screen.in_order), (Shown::Unknown, false));
        }
    }

    #[test]
    fn a_picture_so_faint_it_could_be_noise_is_not_told() {
        let mut shown = frame(1920, 1080);
        draw(&mut shown, &GAME.tab, (0.0, 0.0), (DARK, DARK + 0x08_0808));
        assert_eq!(look(&shown).shown, Shown::Unknown);
    }

    #[test]
    fn a_picture_a_little_beside_its_place_is_found_and_not_one_far_off() {
        for size in SIZES {
            for (by, found) in [
                ((2.0, -2.0), Shown::Artifacts),
                ((-1.4, 1.7), Shown::Artifacts),
                ((14.0, 14.0), Shown::Unknown),
            ] {
                let mut shown = frame(size.0, size.1);
                draw(&mut shown, &GAME.tab, by, (DARK, LIGHT));
                assert_eq!(look(&shown).shown, found, "{size:?} {by:?}");
            }
        }
    }

    #[test]
    fn the_thumb_is_read_at_the_windows_scale() {
        let mut shown = frame(1920, 1080);
        assert_eq!(look(&shown).thumb, None);
        paint_thumb(&mut shown, 1288, 400..=429);
        let (top, bottom) = look(&shown).thumb.unwrap();
        assert!((top * 1080.0 - 400.0).abs() < 0.5 && (bottom * 1080.0 - 429.0).abs() < 0.5);
        let mut small = frame(1280, 720);
        // 179 to 208 at 1080 high.
        paint_thumb(&mut small, 859, 119..=138);
        assert!((look(&small).thumb.unwrap().0 - Bag::SIXTEEN_NINE.bar.top).abs() < 0.002);
    }

    /// The bag's details, with the line on a piece made with an elixir.
    fn details(size: (i32, i32), crafted: bool) -> Frame {
        let mut shown = frame(size.0, size.1);
        for y in 0..size.1 {
            for x in 0..size.0 {
                let scale = f64::from(size.1) / 1080.0;
                let (across, down) = (f64::from(x) / scale, f64::from(y) / scale);
                if (1310.0..1800.0).contains(&across) && (405.0..900.0).contains(&down) {
                    let line = crafted && down < 445.0;
                    paint(&mut shown, x, y, if line { 0xDC_C0FE } else { 0xEC_E5D7 });
                }
            }
        }
        shown
    }

    #[test]
    fn a_piece_made_with_an_elixir_is_told_by_its_line_at_any_size_and_tint() {
        for size in SIZES {
            for factors in [
                [1.0, 1.0, 1.0],
                [0.78, 0.78, 0.78],
                [1.0, 0.8, 0.6],
                [0.6, 0.8, 1.0],
            ] {
                for crafted in [false, true] {
                    let mut shown = details(size, crafted);
                    tint(&mut shown, factors);
                    assert_eq!(read_crafted(&shown), Some(crafted), "{size:?} {factors:?}");
                }
            }
        }
    }

    #[test]
    fn details_not_shown_or_half_drawn_are_of_no_piece() {
        assert_eq!(read_crafted(&frame(1920, 1080)), None);
        // The line fading in over the paper, and at one end only.
        let mut shown = details((1920, 1080), false);
        for x in 1310..1800 {
            paint(&mut shown, x, 412, mix(0xEC_E5D7, 0xDC_C0FE, 0.4));
        }
        assert_eq!(read_crafted(&shown), None);
        let mut shown = details((1920, 1080), false);
        paint(&mut shown, 1560, 412, 0xDC_C0FE);
        assert_eq!(read_crafted(&shown), None);
    }

    fn paint_word(frame: &mut Frame, word: &Word) {
        #[expect(clippy::cast_possible_truncation, reason = "a test frame")]
        let at = |(x, y): (f64, f64)| (x.round() as i32, y.round() as i32);
        for (x, y) in word.strokes.map(at) {
            paint(frame, x, y, 0x3E_4150);
        }
        for (x, y) in word.paper.map(at) {
            paint(frame, x, y, 0xDB_E1D8);
        }
    }

    #[test]
    fn the_character_screen_its_list_and_its_button_are_read() {
        let mut characters = frame(1920, 1080);
        paint_marks(&mut characters, &CHARACTERS);
        let panels = read_panels(&characters);
        assert!(panels.characters && !panels.list && !panels.dialog);
        let mut list = frame(1920, 1080);
        paint_marks(&mut list, &LIST);
        // "Replace" has its strokes where "Take off" has paper.
        let replace = Word {
            strokes: [TAKE_OFF.paper[0], TAKE_OFF.paper[1], (1540.0, 1003.0)],
            paper: [TAKE_OFF.strokes[0], TAKE_OFF.strokes[1]],
        };
        paint_word(&mut list, &replace);
        let panels = read_panels(&list);
        assert!(!panels.characters && panels.list && !panels.take_off);
        paint_word(&mut list, &TAKE_OFF);
        let panels = read_panels(&list);
        assert!(panels.list && panels.take_off);
        let mut dialog = frame(1920, 1080);
        paint_marks(&mut dialog, &DIALOG);
        let panels = read_panels(&dialog);
        assert!(panels.dialog && !panels.list && !panels.take_off);
        assert_eq!(read_hint(&dialog), None);
    }

    #[test]
    fn a_dialog_with_one_button_is_told_from_one_with_two() {
        for size in SIZES {
            let mut hint = frame(size.0, size.1);
            assert_eq!(read_hint(&hint), None);
            paint_marks(&mut hint, &HINT);
            assert!(read_hint(&hint).is_some(), "{size:?}");
            assert!(!read_panels(&hint).dialog, "{size:?}");
            // The paper alone, its button still fading in.
            paint_marks(&mut hint, &[mark(870.0, 757.0, 0x98_9BA1)]);
            assert_eq!(read_hint(&hint), None, "{size:?}");
        }
    }

    #[test]
    fn the_box_of_a_hint_is_read_and_a_hint_without_one() {
        const PAPER: u32 = 0xE5_E2DA;
        for size in SIZES {
            let scale = f64::from(size.1) / 1080.0;
            // The box as squares in each other: its outline, 44 wide, and its
            // inside.
            let draw_box = |colors: &[(f64, u32)]| {
                let mut hint = frame(size.0, size.1);
                hint.pixels.fill(PAPER);
                paint_marks(&mut hint, &HINT);
                for y in 0..size.1 {
                    for x in 0..size.0 {
                        let off =
                            |at: i32, middle: f64| ((f64::from(at) + 0.5) / scale - middle).abs();
                        let far = off(x, BOX.0).max(off(y, BOX.1));
                        for (half, color) in colors {
                            if far <= *half {
                                paint(&mut hint, x, y, *color);
                            }
                        }
                    }
                }
                read_hint(&hint)
            };
            let outline = (22.0, 0x97_999D);
            let inside = (20.0, BOX_LIGHT);
            let read = |unticked| Some(Hint { unticked });
            assert_eq!(draw_box(&[outline, inside]), read(true), "{size:?}");
            let tick = (5.0, 0x4A_5367);
            assert_eq!(draw_box(&[outline, inside, tick]), read(false), "{size:?}");
            assert_eq!(draw_box(&[]), read(false), "{size:?}");
        }
    }

    /// The list with its set filter's bar, and the switch in it when there is
    /// one.
    fn filter_bar(size: (i32, i32), switch: bool) -> Frame {
        const GOLD: u32 = 0xDC_BF8C;
        let mut list = frame(size.0, size.1);
        paint_marks(&mut list, &LIST);
        let scale = f64::from(size.1) / 1080.0;
        // Each a bar with round ends: from its left to its right end, and
        // from its middle to its edge.
        let bars = [(24.0, 525.0, 23.5, LIGHT), (34.0, 119.0, 21.0, GOLD)];
        for (left, right, half, color) in bars.into_iter().take(1 + usize::from(switch)) {
            for y in 0..size.1 {
                for x in 0..size.0 {
                    let (across, down) = (
                        (f64::from(x) + 0.5) / scale,
                        (f64::from(y) + 0.5) / scale - 1009.0,
                    );
                    let beside = (left + half - across).max(across - right + half).max(0.0);
                    if beside.hypot(down) <= half {
                        paint(&mut list, x, y, color);
                    }
                }
            }
        }
        list
    }

    #[test]
    fn the_lists_set_filter_is_on_only_with_its_switch_on() {
        for size in SIZES {
            let is_on = |frame: &Frame| {
                let panels = read_panels(frame);
                assert!(panels.list, "{size:?}");
                panels.set_filter
            };
            let mut on = filter_bar(size, true);
            draw(&mut on, &SET_FILTER, (0.0, 0.0), (DARK, LIGHT));
            assert!(is_on(&on), "{size:?}");
            let mut off = filter_bar(size, true);
            draw(&mut off, &SET_FILTER, (0.0, 0.0), (LIGHT, 0xDC_BF8C));
            assert!(!is_on(&off), "{size:?}");
            // No sets picked: the bar alone, or with a funnel on it.
            let mut bar = filter_bar(size, false);
            assert!(!is_on(&bar), "{size:?}");
            draw(&mut bar, &SET_FILTER, (0.0, 0.0), (DARK, LIGHT));
            assert!(!is_on(&bar), "{size:?}");
        }
    }

    #[test]
    fn the_grid_its_filter_and_the_sort_panel_are_told_apart() {
        let mut grid = frame(1920, 1080);
        paint_marks(&mut grid, &GRID);
        let panels = read_panels(&grid);
        assert!(panels.grid && !panels.filter && !panels.sort && panels.inner());
        let mut filter = frame(1920, 1080);
        paint_marks(&mut filter, &FILTER);
        paint_marks(&mut filter, &GRID);
        let panels = read_panels(&filter);
        assert!(panels.filter && !panels.grid && !panels.sort);
        let mut sort = frame(1920, 1080);
        paint_marks(&mut sort, &SORT);
        let panels = read_panels(&sort);
        assert!(panels.sort && !panels.filter && !panels.grid && !panels.list);
    }

    #[test]
    fn the_tab_picked_is_read() {
        let mut list = frame(1920, 1080);
        paint_marks(&mut list, &[mark(TABS[4], TAB_DISC[0], DISC)]);
        assert_eq!(read_panels(&list).slot, None);
        paint_marks(&mut list, &[mark(TABS[4], TAB_DISC[1], DISC)]);
        assert_eq!(read_panels(&list).slot, Some(4));
    }
}
