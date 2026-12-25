// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Locking and starring 5-star artifacts in the bag. With "show 5-star
//! artifacts in order of acquisition" on and no filter, the game lists them
//! newest first, which is their guids from the highest down: where one is
//! follows from the guids the account holds. A click on its cell and one on
//! the lock in the details beside it, and the game's reply names the artifact
//! locked and how. Another one than meant tells the cell's real place (new
//! drops and an inexact scroll move them): its lock is clicked back and the
//! next try goes by that place. A lock clicked only to tell what is picked is
//! always clicked twice and ends as it was, or the user hears that it may not.
//! Unlocking takes an artifact's star too, which locking does not bring back:
//! a star lost that way is clicked on again. So the click on the lock that
//! tells a target leaves it without a star, whatever it had: one on the star
//! then sets it, and locks the piece as well. The game may explain locks and
//! stars in a dialog that such a click brings up, and which takes the clicks
//! after it: it is closed first.

use std::collections::HashMap;
use std::time::Duration;

use super::layout::{Bag, Buttons, HINT_BOX, HINT_CONFIRM};
use super::screen::{Hint, Screen, Shown};

/// How long the game gets to confirm a click. It answers within some 60 ms,
/// but pktmon's ETW path, which stands in where Windows has no real-time
/// stream, flushes only once a second, so a reply may be read seconds late.
pub(super) const REPLY_WAIT: Duration = Duration::from_secs(6);
/// The same before a click counts as not taken, which another click then
/// makes up for. A reply read only after the second click can be this late,
/// one wait for each of the two, and so can the second click's own.
const LATE_WAIT: Duration = Duration::from_secs(13);
/// Takes a reply already read, without waiting for one.
pub(super) const STALE_WAIT: Duration = Duration::from_millis(1);
/// For the details beside the grid to show the cell clicked.
const SELECT_WAIT: Duration = Duration::from_millis(250);
/// Looks at details that show no piece yet.
const DETAILS_LOOKS: usize = 10;
const DETAILS_LOOK: Duration = Duration::from_millis(100);
/// For the grid to come to rest after a scroll.
const SCROLL_WAIT: Duration = Duration::from_millis(400);
/// Tries for one artifact: the first, and corrections.
const TRIES: usize = 4;
/// Clicks at most to put a lock back after the two that told what is picked.
const RESTORES: usize = 2;
/// For a hint to show after the reply to the click that brings it up, and how
/// often it is looked for.
const HINT_WAIT: Duration = Duration::from_millis(300);
const HINT_LOOK: Duration = Duration::from_millis(100);
/// For the box of a hint to show its tick.
const HINT_TICK: Duration = Duration::from_millis(200);
/// For a hint to close, and how often it is looked at again before another
/// click on its button.
const HINT_CLOSE: Duration = Duration::from_millis(500);
const HINT_CLOSE_LOOKS: usize = 4;
/// Clicks at most to close hints.
const HINT_TRIES: usize = 3;
/// How far the thumb may be from the top of its bar with the list at its top.
const AT_TOP: f64 = 3.0 / 1080.0;
/// For the bag to open.
const OPEN_WAIT: Duration = Duration::from_millis(1200);
/// For a tab or a switch to change what the bag shows.
const TAB_WAIT: Duration = Duration::from_millis(700);
/// For Esc to close what it closes.
const BACK_WAIT: Duration = Duration::from_millis(900);
/// Steps to the bag's artifacts at most: each page deep in the menus takes an
/// Esc, then the bag's key and its tab.
const ROUNDS: usize = 8;
/// Looks at a screen that is not known, which may still be opening.
const LOOKS: usize = 4;
const LOOK_WAIT: Duration = Duration::from_millis(500);

/// What ends the actions before they are done, besides the game's answers.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Stop {
    /// The user moved the mouse, or pressed the right button or Esc.
    User,
    /// The game's window is no longer in front, or moved.
    Window,
    /// Windows took no input.
    Input,
    /// The user asked Moongazer to stop.
    Cancelled,
}

/// A lock the game confirmed.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Reply {
    pub guid: u64,
    /// The lock now.
    pub locked: bool,
    /// It was last read so already (see `GameEvent::Locked`).
    pub repeat: bool,
    /// An artifact's star now.
    pub starred: bool,
    /// It was last read with a star and has none now.
    pub star_lost: bool,
}

/// The game as the actions see it.
pub trait Game {
    /// Clicks at a point given as fractions of the game's client area.
    fn click(&mut self, at: (f64, f64)) -> Result<(), Stop>;
    /// Turns the wheel at `at`; negative scrolls the list down.
    fn wheel(&mut self, at: (f64, f64), notches: i32) -> Result<(), Stop>;
    /// The next lock the game confirms within `wait`.
    fn next_lock(&mut self, wait: Duration) -> Result<Option<Reply>, Stop>;
    fn pause(&mut self, wait: Duration) -> Result<(), Stop>;
    /// What the game shows now.
    fn look(&mut self) -> Result<Screen, Stop>;
    /// The hint open, if one is: a dialog with only a "Confirm" button.
    fn hint(&mut self) -> Result<Option<Hint>, Stop>;
    /// Whether the bag's details show a piece made with a Sanctifying Elixir;
    /// none when they show no piece, or are still being drawn.
    fn crafted(&mut self) -> Result<Option<bool>, Stop>;
    /// Presses at `from`, moves to `to` and lets go.
    fn drag(&mut self, from: (f64, f64), to: (f64, f64)) -> Result<(), Stop>;
    /// Presses a key.
    fn press(&mut self, key: Key) -> Result<(), Stop>;
}

/// The game's keys the actions press.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Key {
    /// Opens the bag from the world.
    Bag,
    /// Esc: closes a menu, a panel or a dialog, a step back to the world.
    Back,
    /// Opens the character screen from the world.
    Characters,
    /// Opens the artifact list from the character screen's artifact page.
    Open,
    /// Puts on the piece picked in the artifact list.
    Replace,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Want {
    /// Only selected, its lock and star left as the game has them, whatever
    /// Moongazer's data last read.
    Select,
    /// Locked or not.
    Lock(bool),
    /// With a star, which locks it too, or without one, its lock as it was.
    Star(bool),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Target {
    pub guid: u64,
    /// How it should end.
    pub want: Want,
}

/// Why the actions stopped.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Failure {
    Stopped(Stop),
    /// The bag's artifacts could not be brought up.
    NotBag,
    /// The game shows neither the world, nor the bag, nor a known dialog.
    UnknownScreen,
    /// A dialog that does not close is open.
    Covered,
    /// "Show 5-star artifacts in order of acquisition" could not be turned on.
    NotInOrder,
    /// No reply came to a click on the lock or the star: not the bag, or
    /// another screen.
    NoReply,
    /// A reply said something else than the click should have done.
    Unexpected,
    /// A cell held an artifact this account's data does not know.
    Unknown,
    /// The artifact was not found where it should be.
    NotFound(u64),
}

/// The weapon or artifact whose lock or star may not be as it was.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Changed {
    Nothing,
    Known(u64),
    /// An artifact that had a star, which may be gone, whatever its lock.
    Star(u64),
    /// The one picked then: no reply named it.
    Unknown,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Failed {
    pub failure: Failure,
    pub changed: Changed,
}

impl From<Stop> for Failed {
    fn from(stop: Stop) -> Self {
        Self {
            failure: Failure::Stopped(stop),
            changed: Changed::Nothing,
        }
    }
}

/// Sets each target's lock or star. `order` is the account's 5-star artifacts from
/// the highest guid down, `total` every artifact the bag lists. `done` hears
/// each target that is done.
pub fn run(
    game: &mut impl Game,
    bag: &Bag,
    order: &[u64],
    total: usize,
    targets: &[Target],
    mut done: impl FnMut(u64),
) -> Result<(), Failed> {
    let place: HashMap<u64, i64> = order
        .iter()
        .zip(0..)
        .map(|(guid, index)| (*guid, index))
        .collect();
    let mut targets: Vec<(i64, Target)> = targets
        .iter()
        .map(|target| {
            place
                .get(&target.guid)
                .map(|index| (*index, *target))
                .ok_or(Failed {
                    failure: Failure::NotFound(target.guid),
                    changed: Changed::Nothing,
                })
        })
        .collect::<Result<_, _>>()?;
    // Down the list, so the grid only scrolls one way.
    targets.sort_by_key(|(index, _)| *index);
    let rows = i64::try_from(total.div_ceil(bag.columns as usize)).unwrap_or(i64::MAX);
    let mut grid = Grid {
        bag,
        scroll: 0.0,
        max: bag.max_scroll(rows),
        shift: 0,
    };
    // One left open from before.
    close_hint(game)?;
    let screen = prepare(game, bag)?;
    sort_from_top(game, &grid, screen)?;
    for (index, target) in targets {
        set_one(game, &mut grid, &place, index, target)?;
        done(target.guid);
    }
    // All is done: a stop now only leaves the hint open.
    let _ = settle_hint(game);
    Ok(())
}

/// Closes a hint if one is open, and says whether one was. Its "Don't show
/// again" is ticked first; should that not take, it is closed all the same.
/// By its button, not Esc, which would close what is under a hint already
/// gone.
pub(super) fn close_hint(game: &mut impl Game) -> Result<bool, Stop> {
    let mut closed = false;
    for _ in 0..HINT_TRIES {
        let Some(hint) = game.hint()? else {
            break;
        };
        closed = true;
        let mut ticked = false;
        if hint.unticked {
            game.click(HINT_BOX)?;
            game.pause(HINT_TICK)?;
            let Some(now) = game.hint()? else {
                break;
            };
            ticked = !now.unticked;
        }
        tracing::info!(
            unticked = hint.unticked,
            ticked,
            "in-game actions: closing a hint"
        );
        game.click(HINT_CONFIRM)?;
        // Slow to close, it would let another click through to the cell under
        // its button.
        for _ in 0..HINT_CLOSE_LOOKS {
            game.pause(HINT_CLOSE)?;
            if game.hint()?.is_none() {
                return Ok(true);
            }
        }
    }
    Ok(closed)
}

/// Closes the hint a click on a lock or a star may have brought up, which can
/// show a moment after the reply.
pub(super) fn settle_hint(game: &mut impl Game) -> Result<(), Stop> {
    let mut waited = Duration::ZERO;
    while !close_hint(game)? && waited < HINT_WAIT {
        game.pause(HINT_LOOK)?;
        waited += HINT_LOOK;
    }
    Ok(())
}

/// Brings up the bag's artifacts: Esc closes a dialog, the bag's key opens
/// the bag from the world, and its artifact tab is picked. From a screen not
/// known Esc steps back towards the world, but only until the bag's key was
/// pressed: what is not known then is likely the bag, and the two keys would
/// close and open it round after round. The world itself may not be known,
/// its icons being white on whatever is behind them; Esc then shows Paimon's
/// menu, and Esc again is sure to end in the world.
fn prepare(game: &mut impl Game, bag: &Bag) -> Result<Screen, Failed> {
    let failed = |failure| Failed {
        failure,
        changed: Changed::Nothing,
    };
    let mut screen = recognise(game)?;
    let mut opened = false;
    for _ in 0..ROUNDS {
        match screen.shown {
            Shown::Artifacts => return Ok(screen),
            Shown::OtherTab => {
                game.click(bag.tab)?;
                game.pause(TAB_WAIT)?;
            }
            Shown::World => {
                game.press(Key::Bag)?;
                game.pause(OPEN_WAIT)?;
                opened = true;
            }
            Shown::Menu => {
                game.press(Key::Back)?;
                game.pause(BACK_WAIT)?;
                game.press(Key::Bag)?;
                game.pause(OPEN_WAIT)?;
                opened = true;
            }
            Shown::Unknown if opened => return Err(failed(Failure::UnknownScreen)),
            Shown::Dialog | Shown::Unknown => {
                game.press(Key::Back)?;
                game.pause(BACK_WAIT)?;
            }
        }
        screen = recognise(game)?;
    }
    match screen.shown {
        Shown::Artifacts => Ok(screen),
        Shown::Dialog => Err(failed(Failure::Covered)),
        Shown::Unknown => Err(failed(Failure::UnknownScreen)),
        Shown::OtherTab | Shown::World | Shown::Menu => Err(failed(Failure::NotBag)),
    }
}

/// What the game shows, looked at again while it is not known.
fn recognise(game: &mut impl Game) -> Result<Screen, Stop> {
    let mut screen = game.look()?;
    for _ in 1..LOOKS {
        if screen.shown != Shown::Unknown {
            break;
        }
        game.pause(LOOK_WAIT)?;
        screen = game.look()?;
    }
    Ok(screen)
}

/// Where the grid is: how far the list is scrolled, and how far the cells are
/// from where the guids put them.
struct Grid<'a> {
    bag: &'a Bag,
    /// Kept to the notch, not rounded to rows: a row is not a whole number of
    /// notches, and rounding would add up down a long list.
    scroll: f64,
    max: f64,
    shift: i64,
}

impl Grid<'_> {
    /// Scrolls `cell` into view and returns its middle on screen.
    fn show(&mut self, game: &mut impl Game, cell: i64) -> Result<(f64, f64), Stop> {
        let columns = i64::from(self.bag.columns);
        let (row, column) = (cell.div_euclid(columns), cell.rem_euclid(columns));
        let (view_top, view_bottom) = self.bag.view;
        let y = self.bag.at(row, column, self.scroll).1;
        if y < view_top || y > view_bottom {
            // Its row to the top of the view, which leaves the rows below it
            // in view for the next targets.
            let want = self.bag.at(row, 0, 0.0).1 - self.bag.first.1;
            let want = want.clamp(0.0, self.max);
            #[expect(
                clippy::cast_possible_truncation,
                reason = "a bag's length in notches is a few thousand"
            )]
            let mut notches = ((want - self.scroll) / self.bag.notch).round() as i32;
            // At either end the list stops by itself: a few notches more make
            // sure it is there.
            if want >= self.max {
                notches += 2;
            } else if want <= 0.0 {
                notches -= 2;
            }
            game.wheel(self.bag.first, -notches)?;
            game.pause(SCROLL_WAIT)?;
            self.scroll = (self.scroll + f64::from(notches) * self.bag.notch).clamp(0.0, self.max);
        }
        Ok(self.bag.at(row, column, self.scroll))
    }
}

/// Turns "show 5-star artifacts in order of acquisition" on, which sorts the
/// list again from its top: should it be on already with the list scrolled,
/// it is turned off and on. Should the list stay where it was, its thumb is
/// dragged up, or the wheel turned should that not take or the list have no
/// bar.
fn sort_from_top(game: &mut impl Game, grid: &Grid, mut screen: Screen) -> Result<(), Failed> {
    let bar = grid.bag.bar;
    let at_top = |thumb: Option<(f64, f64)>| thumb.is_some_and(|(top, _)| top <= bar.top + AT_TOP);
    if screen.in_order && at_top(screen.thumb) {
        return Ok(());
    }
    let clicks = if screen.in_order { 2 } else { 1 };
    for _ in 0..clicks {
        game.click(grid.bag.in_order)?;
        game.pause(TAB_WAIT)?;
    }
    screen = game.look()?;
    if !screen.in_order {
        return Err(Failed {
            failure: Failure::NotInOrder,
            changed: Changed::Nothing,
        });
    }
    if at_top(screen.thumb) {
        return Ok(());
    }
    if let Some((top, bottom)) = screen.thumb {
        // Up past the bar's end: the thumb stops there.
        game.drag((bar.x, f64::midpoint(top, bottom)), (bar.x, bar.top / 2.0))?;
        game.pause(SCROLL_WAIT)?;
        if at_top(game.look()?.thumb) {
            return Ok(());
        }
    }
    #[expect(
        clippy::cast_possible_truncation,
        reason = "a bag's length in notches is a few thousand"
    )]
    let up = (grid.max / grid.bag.notch).ceil() as i32 + 2;
    game.wheel(grid.bag.first, up)?;
    Ok(game.pause(SCROLL_WAIT)?)
}

/// Clicks the lock at `at` and reads the reply within `wait`. The click may
/// have changed the lock whether or not a reply comes.
pub(super) fn click_lock(
    game: &mut impl Game,
    at: (f64, f64),
    wait: Duration,
) -> Result<Option<Reply>, Failed> {
    // A lock from before the click, read late, would pass for the reply.
    while game.next_lock(STALE_WAIT)?.is_some() {}
    game.click(at)?;
    game.next_lock(wait).map_err(|stop| Failed {
        failure: Failure::Stopped(stop),
        changed: Changed::Unknown,
    })
}

/// Clicks the lock at `at` back after [`click_lock`], which read `first`:
/// the item, and its lock as it was before and is again. The two clicks are
/// two replies. Only one means the game took one click: another click undoes
/// it. None at all, and nothing tells whether to click on. A star the clicks
/// took is put back by the button at `star`, which weapons have none of. The
/// last click may still bring up a hint.
pub(super) fn restore(
    game: &mut impl Game,
    at: (f64, f64),
    star: Option<(f64, f64)>,
    first: Option<Reply>,
) -> Result<(u64, bool), Failed> {
    let (one, locked) = restore_lock(game, at, first)?;
    // Only a locked artifact had a star to lose, and is locked again.
    if let Some(star) = star
        && one.star_lost
        && locked
    {
        set_star(game, star, one)?;
    }
    Ok((one.guid, locked))
}

/// What may be left changed of the piece a click on its lock gave `reply` for.
fn changed_by(reply: Option<Reply>) -> Changed {
    match reply {
        None => Changed::Unknown,
        Some(reply) if reply.star_lost => Changed::Star(reply.guid),
        Some(reply) => Changed::Known(reply.guid),
    }
}

/// Clicks the star at `at` on, off since the clicks on the lock `one` is a
/// reply to. Once only: with no reply, nothing tells whether another click
/// would take it off.
fn set_star(game: &mut impl Game, at: (f64, f64), one: Reply) -> Result<(), Failed> {
    let failed = |failure| Failed {
        failure,
        changed: changed_by(Some(one)),
    };
    let stopped = |stop| failed(Failure::Stopped(stop));
    settle_hint(game).map_err(stopped)?;
    game.click(at).map_err(stopped)?;
    while let Some(reply) = game.next_lock(LATE_WAIT).map_err(stopped)? {
        if reply.guid != one.guid {
            return Err(failed(Failure::Unexpected));
        }
        // Without a star it is a lock click's, read only now.
        if reply.starred {
            return Ok(());
        }
    }
    Err(failed(Failure::NoReply))
}

/// The lock's part of [`restore`]: the first reply, and the lock again.
fn restore_lock(
    game: &mut impl Game,
    at: (f64, f64),
    first: Option<Reply>,
) -> Result<(Reply, bool), Failed> {
    let unsure = |failure, reply: Option<Reply>| Failed {
        failure,
        changed: changed_by(reply),
    };
    settle_hint(game)
        .and_then(|()| game.click(at))
        .map_err(|stop| unsure(Failure::Stopped(stop), first))?;
    let one = match first {
        Some(reply) => reply,
        None => game
            .next_lock(REPLY_WAIT)
            .map_err(|stop| unsure(Failure::Stopped(stop), None))?
            .ok_or(unsure(Failure::NoReply, None))?,
    };
    let guid = one.guid;
    let failed = |failure| unsure(failure, Some(one));
    let stopped = |stop| failed(Failure::Stopped(stop));
    match game.next_lock(LATE_WAIT).map_err(stopped)? {
        Some(two) if two.guid == guid && two.locked != one.locked => {
            return Ok((one, two.locked));
        }
        Some(_) => return Err(failed(Failure::Unexpected)),
        None => {}
    }
    // The second click's reply, the first's never read: the lock is back
    // already, and a click would change it.
    if first.is_none() && one.repeat {
        return Err(failed(Failure::NoReply));
    }
    let was = !one.locked;
    for _ in 0..RESTORES {
        // A hint may have taken the click before.
        close_hint(game).map_err(stopped)?;
        game.click(at).map_err(stopped)?;
        // Until no more come: one of the clicks before may be read only now.
        let mut now = None;
        while let Some(reply) = game.next_lock(LATE_WAIT).map_err(stopped)? {
            if reply.guid != guid {
                return Err(failed(Failure::Unexpected));
            }
            now = Some(reply.locked);
        }
        match now {
            Some(now) if now == was => return Ok((one, was)),
            // The second click was taken after all, its reply never read.
            Some(_) => {}
            None => return Err(failed(Failure::NoReply)),
        }
    }
    Err(failed(Failure::Unexpected))
}

/// The buttons of the piece picked, by what its details show; none when they
/// stay unknown.
fn find_buttons(game: &mut impl Game, bag: &Bag) -> Result<Option<Buttons>, Stop> {
    for look in 0..DETAILS_LOOKS {
        // A hint may cover them, opened since it was last looked for.
        if look > 0 && !close_hint(game)? {
            game.pause(DETAILS_LOOK)?;
        }
        if let Some(crafted) = game.crafted()? {
            return Ok(Some(bag.buttons(crafted)));
        }
    }
    Ok(None)
}

fn set_one(
    game: &mut impl Game,
    grid: &mut Grid,
    place: &HashMap<u64, i64>,
    index: i64,
    target: Target,
) -> Result<(), Failed> {
    let mut wait = REPLY_WAIT;
    for _ in 0..TRIES {
        let cell = index + grid.shift;
        if cell < 0 {
            break;
        }
        // The hint of the lock before would take the wheel and the click, which
        // may be on its button.
        settle_hint(game)?;
        let at = grid.show(game, cell)?;
        game.click(at)?;
        game.pause(SELECT_WAIT)?;
        // One that opened only now may have taken it.
        if close_hint(game)? {
            game.click(at)?;
            game.pause(SELECT_WAIT)?;
        }
        let mut buttons = find_buttons(game, grid.bag)?.ok_or(Failed {
            failure: Failure::UnknownScreen,
            changed: Changed::Nothing,
        })?;
        let mut reply = click_lock(game, buttons.lock, wait)?;
        if reply.is_none() {
            // The details may still have shown the piece before, with its
            // buttons elsewhere: then the click hit nothing.
            let now = find_buttons(game, grid.bag).map_err(|stop| Failed {
                failure: Failure::Stopped(stop),
                changed: Changed::Unknown,
            })?;
            if let Some(now) = now
                && now != buttons
            {
                tracing::info!("in-game actions: the buttons moved, clicking the lock again");
                buttons = now;
                // Whatever stops it, the click before had no reply.
                reply = click_lock(game, buttons.lock, wait).map_err(|failed| Failed {
                    changed: Changed::Unknown,
                    ..failed
                })?;
            }
        }
        if reply.is_some_and(|reply| {
            reply.guid == target.guid && target.want == Want::Lock(reply.locked)
        }) {
            return Ok(());
        }
        // Without a star now, and the star brings the lock.
        if target.want == Want::Star(true)
            && let Some(one) = reply
            && one.guid == target.guid
        {
            return set_star(game, buttons.star, one);
        }
        // Another artifact, one set already, only to be selected or without
        // its star, or not known: the lock goes back.
        let (one, locked) = restore_lock(game, buttons.lock, reply)?;
        let guid = one.guid;
        let starred = match target.want {
            Want::Star(star) if guid == target.guid => star,
            _ => one.star_lost && locked,
        };
        if starred {
            set_star(game, buttons.star, one)?;
        }
        if guid == target.guid {
            if !matches!(target.want, Want::Lock(lock) if lock != locked) {
                return Ok(());
            }
            // It still has to be set: its reply came late, or the click was
            // not taken. Once more, with time for a late one.
            if wait == LATE_WAIT {
                return Err(Failed {
                    failure: Failure::NoReply,
                    changed: Changed::Nothing,
                });
            }
            wait = LATE_WAIT;
            continue;
        }
        // Its place says where the cells are.
        let Some(&found) = place.get(&guid) else {
            return Err(Failed {
                failure: Failure::Unknown,
                changed: Changed::Nothing,
            });
        };
        grid.shift = cell - found;
    }
    Err(Failed {
        failure: Failure::NotFound(target.guid),
        changed: Changed::Nothing,
    })
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use super::*;
    use crate::ingame::fake_locks::{Faults, Locks};

    /// A bag of `shown` guids, newest first, and the game's lock on each.
    struct FakeBag {
        bag: Bag,
        shown: Vec<u64>,
        locks: Locks,
        /// How far the list is scrolled down.
        scroll: f64,
        selected: Option<u64>,
        clicks: usize,
        shown_screen: Shown,
        in_order: bool,
        /// What a dialog covers.
        under: Shown,
        /// Whether a drag moves the thumb.
        drags: bool,
        /// Whether the switch takes the list to its top.
        resets: bool,
        /// Notches turned up.
        up: i32,
        /// Whether the key opens the bag.
        opens: bool,
        /// Whether Esc closes a dialog.
        closes: bool,
        /// Whether the tab answers.
        tab_answers: bool,
        /// Looks that do not know the screen.
        blurred: usize,
        /// Whether the bag is known when the key opened it.
        known: bool,
        /// The pieces made with a Sanctifying Elixir.
        crafted: HashSet<u64>,
        /// The piece picked before, and when the one now was.
        before: Option<u64>,
        picked: Duration,
        /// How long the details show the piece before, and then none.
        stale: Duration,
        fading: Duration,
        /// Screens not known over the world that Esc closes one at a time.
        menus: usize,
        /// Whether the world is known.
        world_known: bool,
        keys: Vec<Key>,
    }

    /// The thumb's length.
    const THUMB: f64 = 0.03;

    impl FakeBag {
        fn new(shown: Vec<u64>) -> Self {
            Self {
                bag: Bag::TEST,
                locks: Locks::unlocked(&shown),
                shown,
                scroll: 0.0,
                selected: None,
                clicks: 0,
                shown_screen: Shown::Artifacts,
                in_order: true,
                under: Shown::Artifacts,
                opens: true,
                closes: true,
                tab_answers: true,
                blurred: 0,
                known: true,
                crafted: HashSet::new(),
                before: None,
                picked: Duration::ZERO,
                stale: Duration::ZERO,
                fading: Duration::ZERO,
                menus: 0,
                world_known: true,
                keys: Vec::new(),
                drags: true,
                resets: true,
                up: 0,
            }
        }

        /// How far the thumb moves from the list's top to its end.
        fn travel(&self) -> f64 {
            self.bag.bar.bottom - THUMB - self.bag.bar.top
        }

        fn thumb(&self) -> Option<(f64, f64)> {
            let max = self.bag.max_scroll(self.rows());
            (max > 0.0).then(|| {
                let top = self.bag.bar.top + self.travel() * self.scroll / max;
                (top, top + THUMB)
            })
        }

        fn rows(&self) -> i64 {
            i64::try_from(self.shown.len().div_ceil(self.bag.columns as usize)).unwrap()
        }

        fn is_crafted(&self, guid: Option<u64>) -> bool {
            guid.is_some_and(|guid| self.crafted.contains(&guid))
        }

        /// The buttons of the piece picked, whatever the details show yet.
        fn buttons(&self) -> Buttons {
            self.bag.buttons(self.is_crafted(self.selected))
        }

        /// The cell under a point in view, or none between cells.
        fn cell_at(&self, at: (f64, f64)) -> Option<i64> {
            let (top, bottom) = self.bag.view;
            if at.1 < top - 0.05 || at.1 > bottom + 0.05 {
                return None;
            }
            let row = (at.1 + self.scroll - self.bag.first.1) / self.bag.step.1;
            let column = (at.0 - self.bag.first.0) / self.bag.step.0;
            let on_cell = |place: f64| (place - place.round()).abs() < 0.35;
            if !on_cell(row) || !on_cell(column) || column.round() >= f64::from(self.bag.columns) {
                return None;
            }
            #[expect(clippy::cast_possible_truncation, reason = "a test bag")]
            let (row, column) = (row.round() as i64, column.round() as i64);
            Some(row * i64::from(self.bag.columns) + column)
        }
    }

    impl Game for FakeBag {
        fn click(&mut self, at: (f64, f64)) -> Result<(), Stop> {
            self.locks.check()?;
            if self.locks.hint_takes(at) {
                return Ok(());
            }
            self.clicks += 1;
            if at == self.bag.tab {
                if self.shown_screen == Shown::OtherTab && self.tab_answers {
                    self.shown_screen = Shown::Artifacts;
                }
            } else if at == self.bag.in_order {
                if self.shown_screen == Shown::Artifacts {
                    self.in_order = !self.in_order;
                    if self.resets {
                        self.scroll = 0.0;
                    }
                }
            } else if at == self.buttons().lock {
                if let Some(guid) = self.selected {
                    self.locks.click(guid);
                }
            } else if at == self.buttons().star {
                if let Some(guid) = self.selected {
                    self.locks.click_star(guid);
                }
            } else if let Some(index) = self.cell_at(at) {
                (self.before, self.picked) = (self.selected, self.locks.now);
                self.selected = usize::try_from(index)
                    .ok()
                    .and_then(|index| self.shown.get(index).copied());
            }
            Ok(())
        }

        fn wheel(&mut self, _: (f64, f64), notches: i32) -> Result<(), Stop> {
            if self.locks.hint().is_some() {
                return Ok(());
            }
            self.up += notches.max(0);
            let max = self.bag.max_scroll(self.rows());
            self.scroll = (self.scroll - f64::from(notches) * self.bag.notch).clamp(0.0, max);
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
            let known =
                self.blurred == 0 && (self.world_known || self.shown_screen != Shown::World);
            self.blurred = self.blurred.saturating_sub(1);
            Ok(Screen {
                shown: if known {
                    self.shown_screen
                } else {
                    Shown::Unknown
                },
                in_order: self.in_order,
                thumb: self.thumb(),
            })
        }

        fn hint(&mut self) -> Result<Option<Hint>, Stop> {
            self.locks.check()?;
            Ok(self.locks.hint())
        }

        fn crafted(&mut self) -> Result<Option<bool>, Stop> {
            self.locks.check()?;
            // Darkened behind it.
            if self.locks.hint().is_some() {
                return Ok(None);
            }
            let since = self.locks.now - self.picked;
            Ok(if since < self.stale {
                Some(self.is_crafted(self.before))
            } else if since < self.stale + self.fading {
                None
            } else {
                Some(self.is_crafted(self.selected))
            })
        }

        fn press(&mut self, key: Key) -> Result<(), Stop> {
            self.keys.push(key);
            match (key, self.shown_screen) {
                (Key::Bag, Shown::World) if self.opens => {
                    self.shown_screen = if self.known {
                        Shown::OtherTab
                    } else {
                        self.menus = 1;
                        Shown::Unknown
                    };
                }
                (Key::Back, Shown::Unknown) => {
                    self.menus -= 1;
                    if self.menus == 0 {
                        self.shown_screen = Shown::World;
                    }
                }
                (Key::Back, Shown::Dialog) if self.closes => self.shown_screen = self.under,
                (Key::Back, Shown::World) => self.shown_screen = Shown::Menu,
                (Key::Back, Shown::Menu) => self.shown_screen = Shown::World,
                (Key::Back, Shown::Dialog) | (Key::Bag, Shown::World) => {}
                // Either closes the bag, or does who knows what.
                _ => panic!("{key:?} on {:?}", self.shown_screen),
            }
            Ok(())
        }

        fn drag(&mut self, from: (f64, f64), to: (f64, f64)) -> Result<(), Stop> {
            let Some((top, bottom)) = self.thumb() else {
                return Ok(());
            };
            if self.drags && (top..=bottom).contains(&from.1) {
                let travel = self.travel();
                let moved = (top + to.1 - from.1 - self.bag.bar.top).clamp(0.0, travel);
                self.scroll = moved / travel * self.bag.max_scroll(self.rows());
            }
            Ok(())
        }
    }

    /// With the bag listing just what it shows.
    fn run_all(
        game: &mut FakeBag,
        order: &[u64],
        targets: &[Target],
        done: impl FnMut(u64),
    ) -> Result<(), Failed> {
        let total = game.shown.len();
        let bag = game.bag;
        run(game, &bag, order, total, targets, done)
    }

    fn guids(count: u64) -> Vec<u64> {
        (0..count).map(|n| (7 << 32) + 1000 - n).collect()
    }

    fn lock(guid: u64) -> Target {
        Target {
            guid,
            want: Want::Lock(true),
        }
    }

    fn select(guid: u64) -> Target {
        Target {
            guid,
            want: Want::Select,
        }
    }

    fn star(guid: u64, star: bool) -> Target {
        Target {
            guid,
            want: Want::Star(star),
        }
    }

    #[test]
    fn each_target_is_locked_where_the_guids_put_it() {
        let order = guids(200);
        let mut game = FakeBag::new(order.clone());
        let targets = [lock(order[3]), lock(order[90]), lock(order[41])];
        let mut done = Vec::new();
        run_all(&mut game, &order, &targets, |guid| done.push(guid)).unwrap();
        assert_eq!(done, [order[3], order[41], order[90]]);
        let locked: Vec<u64> = order
            .iter()
            .copied()
            .filter(|g| game.locks.locked[g])
            .collect();
        assert_eq!(locked, [order[3], order[41], order[90]]);
        // A cell and the lock each.
        assert_eq!(game.clicks, 6);
    }

    #[test]
    fn artifacts_gone_since_the_data_move_the_cells_back_and_are_clicked_back() {
        let order = guids(100);
        let shown: Vec<u64> = order
            .iter()
            .copied()
            .filter(|guid| *guid != order[2] && *guid != order[10])
            .collect();
        let mut game = FakeBag::new(shown);
        run_all(&mut game, &order, &[lock(order[30])], |_| {}).unwrap();
        assert!(game.locks.locked[&order[30]]);
        assert_eq!(
            game.locks.locked.values().filter(|locked| **locked).count(),
            1
        );
        // The wrong cell's lock and back, then the right one's.
        assert_eq!(game.clicks, 3 + 2);
    }

    #[test]
    fn an_artifact_the_data_lacks_stops_with_its_lock_clicked_back() {
        let order = guids(100);
        let mut shown = vec![(7 << 32) + 2000];
        shown.extend(&order);
        let mut game = FakeBag::new(shown);
        let failed = run_all(&mut game, &order, &[lock(order[0])], |_| {}).unwrap_err();
        assert_eq!(failed.failure, Failure::Unknown);
        assert_eq!(
            game.locks.locked.values().filter(|locked| **locked).count(),
            0
        );
    }

    #[test]
    fn the_switch_takes_the_list_to_its_top_first() {
        let order = guids(300);
        let mut game = FakeBag::new(order.clone());
        game.scroll = 1.37;
        run_all(&mut game, &order, &[lock(order[2])], |_| {}).unwrap();
        assert!(game.locks.locked[&order[2]] && game.in_order);
        // Off and on, then a cell and the lock.
        assert_eq!((game.clicks, game.up), (4, 0));
    }

    #[test]
    fn the_thumb_takes_the_list_up_when_the_switch_does_not() {
        let order = guids(300);
        let mut game = FakeBag::new(order.clone());
        game.scroll = 1.37;
        game.resets = false;
        run_all(
            &mut game,
            &order,
            &[lock(order[2]), lock(order[150])],
            |_| {},
        )
        .unwrap();
        assert!(game.locks.locked[&order[2]] && game.locks.locked[&order[150]]);
        assert_eq!(game.clicks, 6);
        // Dragged there, not turned.
        assert_eq!(game.up, 0);
    }

    #[test]
    fn the_wheel_takes_the_list_up_when_the_drag_does_not() {
        let order = guids(300);
        let mut game = FakeBag::new(order.clone());
        game.scroll = 1.37;
        game.drags = false;
        game.resets = false;
        run_all(&mut game, &order, &[lock(order[2])], |_| {}).unwrap();
        assert!(game.locks.locked[&order[2]]);
        assert_eq!(game.clicks, 4);
        assert!(game.up > 0);
    }

    #[test]
    fn the_bag_its_artifacts_and_the_order_are_brought_up_first() {
        let order = guids(20);
        let mut game = FakeBag::new(order.clone());
        game.shown_screen = Shown::World;
        game.in_order = false;
        run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap();
        assert!(game.locks.locked[&order[5]]);
        assert_eq!(game.keys, [Key::Bag]);
        // The tab, the switch, then a cell and the lock.
        assert_eq!(game.clicks, 4);
    }

    #[test]
    fn esc_closes_a_dialog_before_anything_else() {
        let order = guids(20);
        for (under, keys) in [
            (Shown::Artifacts, vec![Key::Back]),
            (Shown::World, vec![Key::Back, Key::Bag]),
        ] {
            let mut game = FakeBag::new(order.clone());
            game.shown_screen = Shown::Dialog;
            game.under = under;
            run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap();
            assert!(game.locks.locked[&order[5]]);
            assert_eq!(game.keys, keys);
        }
    }

    #[test]
    fn esc_steps_back_from_screens_not_known_to_the_world() {
        let order = guids(20);
        let mut game = FakeBag::new(order.clone());
        game.shown_screen = Shown::Unknown;
        game.menus = 3;
        run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap();
        assert!(game.locks.locked[&order[5]]);
        assert_eq!(game.keys, [Key::Back, Key::Back, Key::Back, Key::Bag]);
    }

    #[test]
    fn a_world_not_known_is_told_by_the_menu_over_it() {
        let order = guids(20);
        // From the world, and with the menu open already.
        for (shown, keys) in [
            (Shown::World, vec![Key::Back, Key::Back, Key::Bag]),
            (Shown::Menu, vec![Key::Back, Key::Bag]),
        ] {
            let mut game = FakeBag::new(order.clone());
            game.shown_screen = shown;
            game.world_known = false;
            run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap();
            assert!(game.locks.locked[&order[5]]);
            assert_eq!(game.keys, keys);
        }
    }

    #[test]
    fn a_bag_not_known_is_not_closed_and_opened_over_and_over() {
        let order = guids(20);
        // From the world, and with the bag open already.
        for (shown, menus, keys) in [
            (Shown::World, 0, vec![Key::Bag]),
            (Shown::Unknown, 1, vec![Key::Back, Key::Bag]),
        ] {
            let mut game = FakeBag::new(order.clone());
            game.shown_screen = shown;
            game.menus = menus;
            game.known = false;
            let failed = run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap_err();
            assert_eq!(failed.failure, Failure::UnknownScreen);
            assert_eq!((game.clicks, game.up), (0, 0));
            assert_eq!(game.keys, keys);
        }
    }

    #[test]
    fn screens_never_known_end_it_after_so_many_esc() {
        let order = guids(20);
        let mut game = FakeBag::new(order.clone());
        game.shown_screen = Shown::Unknown;
        game.menus = usize::MAX;
        let failed = run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap_err();
        assert_eq!(failed.failure, Failure::UnknownScreen);
        assert_eq!((game.clicks, game.keys), (0, vec![Key::Back; ROUNDS]));
    }

    #[test]
    fn a_screen_still_opening_is_looked_at_again() {
        let order = guids(20);
        let mut game = FakeBag::new(order.clone());
        game.blurred = LOOKS - 1;
        run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap();
        assert!(game.locks.locked[&order[5]] && game.keys.is_empty());
    }

    #[test]
    fn what_does_not_answer_ends_it() {
        let order = guids(20);
        let stuck = |shown| {
            let mut game = FakeBag::new(order.clone());
            game.shown_screen = shown;
            (game.opens, game.closes, game.tab_answers) = (false, false, false);
            let failed = run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap_err();
            assert!(game.locks.locked.values().all(|locked| !locked));
            (failed.failure, game.clicks, game.keys.len())
        };
        assert_eq!(stuck(Shown::World), (Failure::NotBag, 0, ROUNDS));
        assert_eq!(stuck(Shown::OtherTab), (Failure::NotBag, ROUNDS, 0));
        assert_eq!(stuck(Shown::Dialog), (Failure::Covered, 0, ROUNDS));
    }

    #[test]
    fn cells_far_down_a_long_list_are_hit_without_corrections() {
        // A row is not a whole number of notches: rounded per row, the
        // error would add up to a wrong cell long before the end.
        let order = guids(2400);
        let mut game = FakeBag::new(order.clone());
        let targets: Vec<Target> = [5, 700, 1601, 2390, 2399].map(|n| lock(order[n])).into();
        run_all(&mut game, &order, &targets, |_| {}).unwrap();
        assert!(targets.iter().all(|target| game.locks.locked[&target.guid]));
        assert_eq!(game.clicks, 2 * targets.len());
    }

    #[test]
    fn the_last_row_is_reached_though_the_list_stops_scrolling() {
        let order = guids(203);
        let mut game = FakeBag::new(order.clone());
        let targets = [lock(order[202]), lock(order[196])];
        run_all(&mut game, &order, &targets, |_| {}).unwrap();
        assert!(game.locks.locked[&order[202]] && game.locks.locked[&order[196]]);
        // Straight there: a cell and the lock each.
        assert_eq!(game.clicks, 4);
    }

    #[test]
    fn a_target_set_already_is_clicked_back() {
        let order = guids(20);
        let mut game = FakeBag::new(order.clone());
        game.locks.locked.insert(order[5], true);
        run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap();
        assert!(game.locks.locked[&order[5]]);
    }

    #[test]
    fn a_target_only_to_select_ends_selected_with_its_lock_as_it_was() {
        let order = guids(20);
        for was in [false, true] {
            let mut game = FakeBag::new(order.clone());
            game.locks.locked.insert(order[5], was);
            run_all(&mut game, &order, &[select(order[5])], |_| {}).unwrap();
            assert_eq!(game.locks.locked[&order[5]], was);
            assert_eq!(game.selected, Some(order[5]));
        }
    }

    #[test]
    fn replies_read_seconds_late_still_count() {
        let order = guids(100);
        // One gone since the data: a wrong cell is clicked back as well.
        let shown = order.iter().copied().filter(|guid| *guid != order[2]);
        let mut game = FakeBag::new(shown.collect());
        game.locks.delay = Duration::from_secs(3);
        run_all(
            &mut game,
            &order,
            &[lock(order[5]), select(order[30])],
            |_| {},
        )
        .unwrap();
        let locked: Vec<u64> = order
            .iter()
            .copied()
            .filter(|guid| game.locks.locked.get(guid) == Some(&true))
            .collect();
        assert_eq!(locked, [order[5]]);
    }

    #[test]
    fn a_lock_from_before_the_run_is_not_taken_for_a_reply() {
        let order = guids(100);
        let mut game = FakeBag::new(order.clone());
        game.locks.delay = Duration::from_secs(1);
        game.locks.send(order[9], true, Duration::from_millis(200));
        run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap();
        assert!(game.locks.locked[&order[5]]);
        // Straight there: a cell and the lock.
        assert_eq!(game.clicks, 2);
    }

    /// What goes wrong when a lock is clicked and back, how the run ends, its
    /// hint, and the clicks on the lock and the star.
    type Case = (&'static str, Faults, Result<(), Failure>, Changed, usize);

    fn faults() -> Vec<Case> {
        let late = |click| vec![(click, Duration::from_secs(8))];
        let of = Faults::default;
        let known = Changed::Known(guids(100)[5]);
        let none = Changed::Nothing;
        let no_reply = Err(Failure::NoReply);
        let user = Err(Failure::Stopped(Stop::User));
        #[rustfmt::skip]
        let cases = vec![
            ("nothing", of(), Ok(()), none, 2),
            // Another click would change the lock: it is back already.
            ("the first reply unread", Faults { unread: vec![0], ..of() }, no_reply.clone(), known, 2),
            ("the first reply late", Faults { late: late(0), ..of() }, Ok(()), none, 2),
            // The third tells that the second was taken: a fourth.
            ("the second reply unread", Faults { unread: vec![1], ..of() }, Ok(()), none, 4),
            ("the second reply late", Faults { late: late(1), ..of() }, Ok(()), none, 2),
            ("the first click missed", Faults { missed: vec![0], ..of() }, Ok(()), none, 3),
            ("the second click missed", Faults { missed: vec![1], ..of() }, Ok(()), none, 3),
            ("both replies unread", Faults { unread: vec![0, 1], ..of() }, no_reply.clone(), Changed::Unknown, 2),
            ("both clicks missed", Faults { missed: vec![0, 1], ..of() }, no_reply.clone(), Changed::Unknown, 2),
            ("the click to put it back missed", Faults { missed: vec![1, 2], ..of() }, no_reply, known, 3),
            ("stopped after the first click", Faults { stop_after: Some(0), ..of() }, user.clone(), Changed::Unknown, 1),
            ("stopped after the second click", Faults { stop_after: Some(1), ..of() }, user, known, 2),
        ];
        cases
    }

    #[test]
    fn a_lock_clicked_to_tell_the_piece_ends_as_it_was_or_with_a_hint() {
        let order = guids(100);
        for was in [false, true] {
            for (what, faults, ends, changed, clicks) in faults() {
                let mut game = FakeBag::new(order.clone());
                game.locks.locked.insert(order[5], was);
                game.locks.faults = faults;
                let ended = run_all(&mut game, &order, &[select(order[5])], |_| {});
                let hint = ended.as_ref().err().map(|failed| failed.changed);
                assert_eq!(hint.unwrap_or(Changed::Nothing), changed, "{what}");
                assert_eq!(ended.map_err(|failed| failed.failure), ends, "{what}");
                assert_eq!(game.locks.clicks, clicks, "{what}");
                if changed == Changed::Nothing {
                    assert_eq!(game.locks.locked[&order[5]], was, "{what}");
                    assert!(game.locks.all_read(), "{what}");
                }
            }
        }
    }

    #[test]
    fn a_piece_is_selected_with_its_lock_as_it_was_though_every_reply_is_late() {
        let order = guids(100);
        for was in [false, true] {
            let mut game = FakeBag::new(order.clone());
            game.locks.locked.insert(order[5], was);
            game.locks.delay = Duration::from_secs(8);
            run_all(&mut game, &order, &[select(order[5])], |_| {}).unwrap();
            assert_eq!(game.locks.locked[&order[5]], was);
            assert!(game.locks.all_read());
        }
    }

    #[test]
    fn a_target_is_locked_though_every_reply_is_late() {
        let order = guids(100);
        for was in [false, true] {
            let mut game = FakeBag::new(order.clone());
            game.locks.locked.insert(order[5], was);
            game.locks.delay = Duration::from_secs(8);
            run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap();
            assert!(game.locks.locked[&order[5]]);
        }
    }

    #[test]
    fn however_late_the_replies_a_lock_ends_right_or_with_a_hint() {
        let order = guids(100);
        for tenths in 0..200 {
            for (target, was) in [
                (select(order[5]), false),
                (select(order[5]), true),
                (lock(order[5]), false),
                (lock(order[5]), true),
            ] {
                let mut game = FakeBag::new(order.clone());
                game.locks.locked.insert(order[5], was);
                game.locks.delay = Duration::from_millis(tenths * 100);
                let ended = run_all(&mut game, &order, &[target], |_| {});
                match ended {
                    Ok(()) => assert_eq!(
                        game.locks.locked[&order[5]],
                        was || target.want == Want::Lock(true),
                        "{tenths}"
                    ),
                    Err(failed) => {
                        assert_eq!(failed.failure, Failure::NoReply, "{tenths}");
                        assert_ne!(failed.changed, Changed::Nothing, "{tenths}");
                    }
                }
            }
        }
    }

    #[test]
    fn a_target_whose_clicks_are_missed_over_and_over_is_not_said_to_be_missing() {
        let order = guids(100);
        let mut game = FakeBag::new(order.clone());
        // The first of every three, the click that should have locked it.
        game.locks.faults.missed = vec![0, 3, 6, 9];
        let failed = run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap_err();
        assert_eq!(failed.failure, Failure::NoReply);
        assert!(!game.locks.locked[&order[5]]);
    }

    #[test]
    fn another_piece_hit_ends_as_it_was_whatever_goes_wrong() {
        let order = guids(100);
        // One gone since the data: the first cell tried holds the piece after.
        let shown: Vec<u64> = order.iter().copied().filter(|g| *g != order[2]).collect();
        for (what, faults, ends, changed, _) in faults() {
            let mut game = FakeBag::new(shown.clone());
            game.locks.faults = faults;
            let ended = run_all(&mut game, &order, &[lock(order[4])], |_| {});
            let hint = ended.as_ref().err().map(|failed| failed.changed);
            assert_eq!(hint.unwrap_or(Changed::Nothing), changed, "{what}");
            assert_eq!(ended.map_err(|failed| failed.failure), ends, "{what}");
            if changed == Changed::Nothing {
                assert!(!game.locks.locked[&order[5]], "{what}");
                assert!(game.locks.locked[&order[4]], "{what}");
            }
        }
    }

    #[test]
    fn a_star_taken_with_the_lock_is_put_back_or_told_of() {
        let order = guids(100);
        let late = |click| vec![(click, Duration::from_secs(8))];
        let of = Faults::default;
        let star = Changed::Star(order[5]);
        let none = Changed::Nothing;
        let no_reply = Err(Failure::NoReply);
        let user = Err(Failure::Stopped(Stop::User));
        #[rustfmt::skip]
        let cases: Vec<Case> = vec![
            // The lock and back, then the star.
            ("nothing", of(), Ok(()), none, 3),
            ("the first reply unread", Faults { unread: vec![0], ..of() }, no_reply.clone(), star, 2),
            ("the first reply late", Faults { late: late(0), ..of() }, Ok(()), none, 3),
            ("the second reply unread", Faults { unread: vec![1], ..of() }, Ok(()), none, 5),
            ("the second reply late", Faults { late: late(1), ..of() }, Ok(()), none, 3),
            ("the first click missed", Faults { missed: vec![0], ..of() }, Ok(()), none, 4),
            ("the second click missed", Faults { missed: vec![1], ..of() }, Ok(()), none, 4),
            ("the click to put it back missed", Faults { missed: vec![1, 2], ..of() }, no_reply.clone(), star, 3),
            ("the star's click missed", Faults { missed: vec![2], ..of() }, no_reply.clone(), star, 3),
            ("the star's reply unread", Faults { unread: vec![2], ..of() }, no_reply, star, 3),
            ("the star's reply late", Faults { late: late(2), ..of() }, Ok(()), none, 3),
            ("stopped after the first click", Faults { stop_after: Some(0), ..of() }, user.clone(), Changed::Unknown, 1),
            ("stopped after the second click", Faults { stop_after: Some(1), ..of() }, user.clone(), star, 2),
            ("stopped after the star's click", Faults { stop_after: Some(2), ..of() }, user, star, 3),
        ];
        for (what, faults, ends, changed, clicks) in cases {
            let mut game = FakeBag::new(order.clone());
            game.locks.star(order[5]);
            game.locks.faults = faults;
            let ended = run_all(&mut game, &order, &[select(order[5])], |_| {});
            let hint = ended.as_ref().err().map(|failed| failed.changed);
            assert_eq!(hint.unwrap_or(Changed::Nothing), changed, "{what}");
            assert_eq!(ended.map_err(|failed| failed.failure), ends, "{what}");
            assert_eq!(game.locks.clicks, clicks, "{what}");
            if changed == Changed::Nothing {
                assert!(game.locks.locked[&order[5]], "{what}");
                assert!(game.locks.starred.contains(&order[5]), "{what}");
                assert!(game.locks.all_read(), "{what}");
            }
        }
    }

    #[test]
    fn however_late_the_replies_a_star_stays_or_is_told_of() {
        let order = guids(100);
        for tenths in 0..200 {
            let mut game = FakeBag::new(order.clone());
            game.locks.star(order[5]);
            game.locks.delay = Duration::from_millis(tenths * 100);
            match run_all(&mut game, &order, &[select(order[5])], |_| {}) {
                Ok(()) => assert!(game.locks.starred.contains(&order[5]), "{tenths}"),
                Err(failed) => assert!(
                    matches!(failed.changed, Changed::Star(_) | Changed::Unknown),
                    "{tenths}"
                ),
            }
        }
    }

    #[test]
    fn a_starred_piece_hit_by_mistake_keeps_its_star() {
        let order = guids(100);
        // One gone since the data: the first cell tried holds the piece after.
        let shown: Vec<u64> = order.iter().copied().filter(|g| *g != order[2]).collect();
        let mut game = FakeBag::new(shown);
        game.locks.star(order[5]);
        run_all(&mut game, &order, &[lock(order[4])], |_| {}).unwrap();
        assert!(game.locks.locked[&order[4]] && game.locks.locked[&order[5]]);
        assert_eq!(game.locks.starred, [order[5]].into());
    }

    #[test]
    fn a_starred_target_is_unlocked_without_its_star_clicked() {
        let order = guids(20);
        let mut game = FakeBag::new(order.clone());
        game.locks.star(order[5]);
        let unlock = Target {
            guid: order[5],
            want: Want::Lock(false),
        };
        run_all(&mut game, &order, &[unlock], |_| {}).unwrap();
        assert!(!game.locks.locked[&order[5]] && game.locks.starred.is_empty());
        assert_eq!(game.locks.clicks, 1);
    }

    /// The lock and the star of a piece before a run.
    const STATES: [(bool, bool); 3] = [(false, false), (true, false), (true, true)];

    /// With the piece `guid` as `state` says, and every other of these as a
    /// neighbour hit by mistake could be: with a star, locked or neither.
    fn with_stars(shown: &[u64], guid: u64, (locked, starred): (bool, bool)) -> FakeBag {
        let mut game = FakeBag::new(shown.to_vec());
        for (index, other) in shown.iter().enumerate() {
            match index % 3 {
                0 => game.locks.star(*other),
                1 => _ = game.locks.locked.insert(*other, true),
                _ => {}
            }
        }
        game.locks.locked.insert(guid, locked);
        game.locks.starred.remove(&guid);
        if starred {
            game.locks.star(guid);
        }
        game
    }

    #[test]
    fn a_star_is_set_or_taken_off_and_nothing_else_changes() {
        let order = guids(100);
        // All there; and one or two gone since the data, so that another
        // piece is hit first.
        for gone in 0..3 {
            let shown = &order[gone..];
            for at in 20..23 {
                let guid = order[at];
                for (locked, starred) in STATES {
                    for want in [true, false] {
                        for crafted in [vec![], vec![guid], order[at + 1..at + 3].to_vec()] {
                            let mut game = with_stars(shown, guid, (locked, starred));
                            game.crafted = crafted.into_iter().collect();
                            let mut locks = game.locks.locked.clone();
                            let mut stars = game.locks.starred.clone();
                            run_all(&mut game, &order, &[star(guid, want)], |_| {}).unwrap();
                            locks.insert(guid, locked || want);
                            stars.remove(&guid);
                            stars.extend(want.then_some(guid));
                            assert_eq!(game.selected, Some(guid));
                            assert_eq!(game.locks.locked, locks);
                            assert_eq!(game.locks.starred, stars);
                            assert!(game.locks.all_read());
                            if gone == 0 {
                                // The lock, and the star or the lock back.
                                assert_eq!(game.locks.clicks, 2);
                            }
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn a_star_ends_as_wanted_or_the_piece_is_told_of_whatever_goes_wrong() {
        let order = guids(100);
        let guid = order[5];
        let late = |click| vec![(click, Duration::from_secs(8))];
        let of = Faults::default;
        let faults: [fn(usize) -> Faults; 4] = [
            |click| Faults {
                missed: vec![click],
                ..Faults::default()
            },
            |click| Faults {
                unread: vec![click],
                ..Faults::default()
            },
            |click| Faults {
                stop_after: Some(click),
                ..Faults::default()
            },
            |click| Faults {
                missed: vec![click, click + 1],
                ..Faults::default()
            },
        ];
        for (locked, starred) in STATES {
            for want in [true, false] {
                let ends = |faults: Faults| {
                    let mut game = with_stars(&order, guid, (locked, starred));
                    game.locks.faults = faults;
                    let ended = run_all(&mut game, &order, &[star(guid, want)], |_| {});
                    let now = (game.locks.locked[&guid], game.locks.starred.contains(&guid));
                    (ended, now)
                };
                let done = (locked || want, want);
                for click in 0..3 {
                    // Late, or with a hint: it only takes longer.
                    let hints = [0, 100, 250].map(|after| Faults {
                        hints: vec![(click, Duration::from_millis(after))],
                        ..of()
                    });
                    let slow = Faults {
                        late: late(click),
                        ..of()
                    };
                    for faults in hints.into_iter().chain([slow]) {
                        assert_eq!(ends(faults), (Ok(()), done), "{click}");
                    }
                    for faults in faults {
                        let (ended, now) = ends(faults(click));
                        match ended {
                            Ok(()) => assert_eq!(now, done, "{click}"),
                            Err(failed) => assert!(
                                match failed.changed {
                                    Changed::Nothing => now == (locked, starred),
                                    Changed::Known(told) => told == guid && !starred,
                                    Changed::Star(told) => told == guid && starred,
                                    Changed::Unknown => true,
                                },
                                "{click} {failed:?}"
                            ),
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn however_late_the_replies_a_star_ends_as_wanted_or_is_told_of() {
        let order = guids(100);
        let guid = order[5];
        for tenths in 0..200 {
            for (locked, starred) in STATES {
                for want in [true, false] {
                    let mut game = with_stars(&order, guid, (locked, starred));
                    game.locks.delay = Duration::from_millis(tenths * 100);
                    match run_all(&mut game, &order, &[star(guid, want)], |_| {}) {
                        Ok(()) => {
                            assert_eq!(game.locks.starred.contains(&guid), want, "{tenths}");
                            assert_eq!(game.locks.locked[&guid], locked || want, "{tenths}");
                        }
                        Err(failed) => assert_ne!(failed.changed, Changed::Nothing, "{tenths}"),
                    }
                }
            }
        }
    }

    #[test]
    fn a_stop_while_a_star_is_set_leaves_nothing_changed_unsaid() {
        let order = guids(100);
        // One gone since the data: another piece is hit first.
        let shown = &order[1..];
        let guid = order[5];
        for (locked, starred) in STATES {
            for want in [true, false] {
                for stop in (0..8000).step_by(20) {
                    let mut game = with_stars(shown, guid, (locked, starred));
                    let before = (game.locks.locked.clone(), game.locks.starred.clone());
                    game.locks.faults.stop_at = Some(Duration::from_millis(stop));
                    let ended = run_all(&mut game, &order, &[star(guid, want)], |_| {});
                    let as_was =
                        (&game.locks.locked, &game.locks.starred) == (&before.0, &before.1);
                    let told = ended
                        .as_ref()
                        .is_err_and(|failed| failed.changed != Changed::Nothing);
                    assert!(ended.is_ok() || as_was || told, "{stop}");
                }
            }
        }
    }

    #[test]
    fn a_hint_a_lock_or_a_star_brings_up_is_closed_before_going_on() {
        let order = guids(200);
        let mut cases: Vec<Vec<usize>> = (0..3).map(|click| vec![click]).collect();
        cases.push((0..3).collect());
        for clicks in cases {
            // With the click, and after its reply.
            for late in [0, 100, 250] {
                let hints = clicks.iter().map(|n| (*n, Duration::from_millis(late)));
                let mut game = FakeBag::new(order.clone());
                game.locks.star(order[5]);
                game.locks.faults.hints = hints.clone().collect();
                // The lock and back, then the star.
                run_all(&mut game, &order, &[select(order[5])], |_| {}).unwrap();
                assert!(game.locks.locked[&order[5]], "{clicks:?} {late}");
                assert_eq!(game.locks.starred, [order[5]].into(), "{clicks:?} {late}");
                assert_eq!(game.selected, Some(order[5]));
                assert_eq!(game.locks.clicks, 3, "{clicks:?} {late}");
                assert_eq!(game.locks.hinted(), (clicks.len(), clicks.len(), 0));
                // One lock each: in the same row, further down, and the last.
                let mut game = FakeBag::new(order.clone());
                game.locks.faults.hints = hints.collect();
                let targets = [lock(order[3]), lock(order[4]), lock(order[150])];
                run_all(&mut game, &order, &targets, |_| {}).unwrap();
                let locked = order.iter().filter(|guid| game.locks.locked[*guid]);
                let wanted = [&order[3], &order[4], &order[150]];
                assert_eq!(locked.collect::<Vec<_>>(), wanted, "{clicks:?} {late}");
                assert_eq!(game.locks.clicks, 3, "{clicks:?} {late}");
                assert_eq!(game.locks.hinted(), (clicks.len(), clicks.len(), 0));
            }
        }
    }

    #[test]
    fn a_hint_is_closed_before_a_cell_under_its_button_is_clicked() {
        let order = guids(32);
        let mut game = FakeBag::new(order.clone());
        game.bag = Bag::SIXTEEN_NINE;
        game.locks.faults.hints = vec![(0, Duration::ZERO)];
        run_all(
            &mut game,
            &order,
            &[lock(order[0]), lock(order[29])],
            |_| {},
        )
        .unwrap();
        assert!(game.locks.locked[&order[0]] && game.locks.locked[&order[29]]);
        assert_eq!(game.locks.clicks, 2);
        assert_eq!(game.locks.hinted(), (1, 1, 0));
    }

    #[test]
    fn a_hint_slow_to_close_is_not_clicked_through() {
        let order = guids(32);
        for click in 0..3 {
            for lingers in [600, 800, 1500] {
                let mut game = FakeBag::new(order.clone());
                game.bag = Bag::SIXTEEN_NINE;
                game.locks.star(order[5]);
                game.locks.faults.hints = vec![(click, Duration::ZERO)];
                game.locks.faults.lingers = Duration::from_millis(lingers);
                run_all(&mut game, &order, &[select(order[5])], |_| {}).unwrap();
                assert_eq!(game.selected, Some(order[5]), "{click} {lingers}");
                assert_eq!(game.locks.starred, [order[5]].into());
                let locked = order.iter().filter(|guid| game.locks.locked[*guid]);
                assert_eq!(locked.collect::<Vec<_>>(), [&order[5]]);
            }
        }
    }

    #[test]
    fn a_hint_that_misses_its_click_is_clicked_again_and_stays_ticked() {
        let order = guids(20);
        let mut game = FakeBag::new(order.clone());
        game.locks.faults.hints = vec![(0, Duration::ZERO)];
        game.locks.faults.confirms_missed = 1;
        run_all(&mut game, &order, &[select(order[5])], |_| {}).unwrap();
        assert!(!game.locks.locked[&order[5]]);
        assert_eq!(game.locks.hinted(), (1, 1, 0));
    }

    #[test]
    fn a_hint_that_opens_with_the_next_cell_clicked_costs_no_lock_click() {
        let order = guids(20);
        // Before the cell is clicked, and after.
        for late in [330, 400] {
            let mut game = FakeBag::new(order.clone());
            game.locks.faults.hints = vec![(0, Duration::from_millis(late))];
            run_all(&mut game, &order, &[lock(order[3]), lock(order[4])], |_| {}).unwrap();
            assert!(game.locks.locked[&order[3]] && game.locks.locked[&order[4]]);
            assert_eq!(game.locks.clicks, 2, "{late}");
        }
    }

    #[test]
    fn a_stop_while_hints_are_closed_leaves_no_lock_changed_unsaid() {
        let order = guids(20);
        // Hints with each click; and one that takes the click back, which is
        // made up for once its reply did not come.
        for (hints, late, stops) in [(3, 0, 0..5000), (1, 320, 13_000..17_000)] {
            for stop in stops.step_by(20) {
                let mut game = FakeBag::new(order.clone());
                game.locks.star(order[5]);
                let late = Duration::from_millis(late);
                game.locks.faults.hints = (0..hints).map(|click| (click, late)).collect();
                game.locks.faults.stop_at = Some(Duration::from_millis(stop));
                let ended = run_all(&mut game, &order, &[select(order[5])], |_| {});
                let as_was = game.locks.locked[&order[5]] && game.locks.starred.contains(&order[5]);
                let told = ended.is_err_and(|failed| failed.changed != Changed::Nothing);
                assert!(as_was || told, "{hints} {stop}");
            }
        }
    }

    #[test]
    fn a_hint_whose_box_does_not_answer_is_closed_all_the_same() {
        let order = guids(20);
        let mut game = FakeBag::new(order.clone());
        game.locks.faults.hints = vec![(0, Duration::ZERO)];
        game.locks.faults.no_tick = true;
        run_all(&mut game, &order, &[select(order[5])], |_| {}).unwrap();
        assert!(!game.locks.locked[&order[5]]);
        assert_eq!(game.locks.hinted(), (1, 0, 0));
    }

    #[test]
    fn a_hint_that_takes_the_click_back_is_closed_for_another() {
        let order = guids(20);
        let mut taken = 0;
        for late in (260..700).step_by(10) {
            let mut game = FakeBag::new(order.clone());
            game.locks.faults.hints = vec![(0, Duration::from_millis(late))];
            run_all(&mut game, &order, &[select(order[5])], |_| {}).unwrap();
            assert!(!game.locks.locked[&order[5]], "{late}");
            taken += game.locks.hinted().2;
        }
        assert!(taken > 0);
    }

    #[test]
    fn a_hint_long_after_the_reply_leaves_no_lock_changed_unsaid() {
        let order = guids(100);
        for click in 0..5 {
            for tenths in 4..100 {
                let mut game = FakeBag::new(order.clone());
                game.locks.star(order[5]);
                game.locks.faults.hints = vec![(click, Duration::from_millis(tenths * 100))];
                let targets = [select(order[5]), lock(order[6]), lock(order[90])];
                let mut done = Vec::new();
                let ended = run_all(&mut game, &order, &targets, |guid| done.push(guid));
                let right = game.locks.starred == [order[5]].into()
                    && order.iter().all(|guid| {
                        let locked = *guid == order[5] || done[..].contains(guid);
                        game.locks.locked[guid] == locked
                    });
                let told = ended.is_err_and(|failed| failed.changed != Changed::Nothing);
                assert!(right || told, "{click} {tenths}");
            }
        }
    }

    #[test]
    fn a_piece_made_with_an_elixir_is_set_or_selected_by_its_lower_buttons() {
        let order = guids(100);
        let starred = order[5];
        for want in [Want::Lock(true), Want::Lock(false), Want::Select] {
            // A plain one, a crafted one next to it, and crafted ones with a
            // star, locked and not.
            for at in [3, 4, 5, 6] {
                for was in [false, true] {
                    let mut game = FakeBag::new(order.clone());
                    game.crafted = order[4..=7].iter().copied().collect();
                    game.locks.star(starred);
                    if order[at] != starred {
                        game.locks.locked.insert(order[at], was);
                    }
                    let was = game.locks.locked.clone();
                    let target = Target {
                        guid: order[at],
                        want,
                    };
                    run_all(&mut game, &order, &[target], |_| {}).unwrap();
                    assert_eq!(game.selected, Some(order[at]));
                    for guid in &order {
                        let locked = match want {
                            Want::Lock(lock) if *guid == order[at] => lock,
                            _ => was[guid],
                        };
                        assert_eq!(game.locks.locked[guid], locked);
                    }
                    let keeps = at != 5 || want != Want::Lock(false);
                    assert_eq!(game.locks.starred.contains(&starred), keeps);
                }
            }
        }
    }

    #[test]
    fn a_crafted_piece_hit_by_mistake_ends_as_it_was() {
        let order = guids(100);
        // One gone since the data: the first cell tried holds the piece after.
        let shown: Vec<u64> = order.iter().copied().filter(|g| *g != order[2]).collect();
        for want in [Want::Lock(true), Want::Select, Want::Star(true)] {
            // Only the piece hit, only the target, and both.
            for crafted in [vec![order[5]], vec![order[4]], order[4..=5].to_vec()] {
                let mut game = FakeBag::new(shown.clone());
                game.crafted = crafted.into_iter().collect();
                game.locks.star(order[5]);
                let target = Target {
                    guid: order[4],
                    want,
                };
                run_all(&mut game, &order, &[target], |_| {}).unwrap();
                assert_eq!(game.selected, Some(order[4]));
                assert_eq!(game.locks.locked[&order[4]], want != Want::Select);
                assert!(game.locks.locked[&order[5]]);
                let mut starred = HashSet::from([order[5]]);
                if want == Want::Star(true) {
                    starred.insert(order[4]);
                }
                assert_eq!(game.locks.starred, starred);
            }
        }
    }

    #[test]
    fn details_slow_to_show_the_piece_picked_cost_no_lock() {
        let order = guids(100);
        for (stale, fading) in [(0, 400), (240, 300), (400, 0), (400, 200), (2000, 0)] {
            // From a plain piece to a crafted one and back.
            for crafted in [3, 4] {
                let slow = || {
                    let mut game = FakeBag::new(order.clone());
                    game.crafted = [order[crafted]].into();
                    game.stale = Duration::from_millis(stale);
                    game.fading = Duration::from_millis(fading);
                    game
                };
                let mut game = slow();
                let targets = [lock(order[3]), lock(order[4])];
                run_all(&mut game, &order, &targets, |_| {}).unwrap();
                let locked = order.iter().filter(|guid| game.locks.locked[*guid]);
                assert_eq!(locked.collect::<Vec<_>>(), [&order[3], &order[4]]);
                assert_eq!(game.locks.clicks, 2, "{stale} {fading}");
                // Only selected, their stars put back.
                let mut game = slow();
                game.locks.star(order[3]);
                game.locks.star(order[4]);
                let targets = [select(order[3]), select(order[4])];
                run_all(&mut game, &order, &targets, |_| {}).unwrap();
                assert_eq!(game.locks.starred, [order[3], order[4]].into());
                assert_eq!(game.locks.clicks, 6, "{stale} {fading}");
            }
        }
    }

    #[test]
    fn a_hint_over_the_details_is_closed_and_the_run_goes_on() {
        let order = guids(20);
        for late in (0..2000).step_by(10) {
            let mut game = FakeBag::new(order.clone());
            game.crafted = [order[4]].into();
            game.fading = Duration::from_millis(400);
            game.locks.faults.hints = vec![(0, Duration::from_millis(late))];
            let ended = run_all(&mut game, &order, &[lock(order[3]), lock(order[4])], |_| {});
            assert_eq!(ended, Ok(()), "{late}");
            let locked = order.iter().filter(|guid| game.locks.locked[*guid]);
            assert_eq!(locked.collect::<Vec<_>>(), [&order[3], &order[4]], "{late}");
        }
    }

    #[test]
    fn a_stop_while_details_are_slow_leaves_no_lock_changed_unsaid() {
        let order = guids(100);
        for stop in (0..12_000).step_by(20) {
            let mut game = FakeBag::new(order.clone());
            game.crafted = [order[5]].into();
            game.locks.star(order[5]);
            game.stale = Duration::from_millis(400);
            game.locks.faults.stop_at = Some(Duration::from_millis(stop));
            let ended = run_all(&mut game, &order, &[select(order[5])], |_| {});
            let as_was = game.locks.locked[&order[5]] && game.locks.starred.contains(&order[5]);
            let told = ended.is_err_and(|failed| failed.changed != Changed::Nothing);
            assert!(as_was || told, "{stop}");
        }
    }

    #[test]
    fn details_never_known_stop_it_before_a_lock_is_clicked() {
        let order = guids(100);
        let mut game = FakeBag::new(order.clone());
        game.fading = Duration::MAX / 2;
        let failed = run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap_err();
        assert_eq!(failed.failure, Failure::UnknownScreen);
        assert_eq!(failed.changed, Changed::Nothing);
        // The cell alone.
        assert_eq!((game.clicks, game.locks.clicks), (1, 0));
    }

    #[test]
    fn a_hint_left_open_is_closed_first() {
        let order = guids(20);
        let mut game = FakeBag::new(order.clone());
        game.shown_screen = Shown::World;
        game.locks.open_hint();
        run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap();
        assert!(game.locks.locked[&order[5]]);
        assert_eq!(game.locks.hinted(), (1, 1, 0));
        assert_eq!(game.keys, [Key::Bag]);
    }

    #[test]
    fn a_target_to_lock_is_locked_though_its_first_click_was_missed_or_read_late() {
        let order = guids(100);
        let late = vec![(0, Duration::from_secs(8))];
        for faults in [
            Faults {
                missed: vec![0],
                ..Faults::default()
            },
            Faults {
                late,
                ..Faults::default()
            },
        ] {
            let mut game = FakeBag::new(order.clone());
            game.locks.faults = faults;
            run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap();
            assert!(game.locks.locked[&order[5]]);
        }
    }

    #[test]
    fn no_reply_stops_with_the_piece_picked_to_check() {
        let order = guids(20);
        let mut game = FakeBag::new(Vec::new());
        let failed = run_all(&mut game, &order, &[lock(order[5])], |_| {}).unwrap_err();
        assert_eq!(
            failed,
            Failed {
                failure: Failure::NoReply,
                changed: Changed::Unknown
            }
        );
    }

    #[test]
    fn a_guid_the_data_lacks_cannot_be_a_target() {
        let order = guids(20);
        let mut game = FakeBag::new(order.clone());
        let failed = run_all(&mut game, &order, &[lock(1)], |_| {}).unwrap_err();
        assert_eq!(failed.failure, Failure::NotFound(1));
        assert_eq!(game.clicks, 0);
    }
}
