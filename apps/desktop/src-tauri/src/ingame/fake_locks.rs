// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! The game's locks for the tests: clicks it takes or not, and replies read
//! at once, late or never.

use std::collections::{HashMap, HashSet};
use std::time::Duration;

use super::lock::{Reply, Stop};
use super::screen::Hint;

/// What goes wrong with the clicks on locks and stars, each counted from 0.
#[derive(Default)]
pub struct Faults {
    /// The game does not take these.
    pub missed: Vec<usize>,
    /// The replies to these are never read.
    pub unread: Vec<usize>,
    /// The replies to these are read this late.
    pub late: Vec<(usize, Duration)>,
    /// The user stops it right after this one.
    pub stop_after: Option<usize>,
    /// These bring up a hint, this long after the game takes them.
    pub hints: Vec<(usize, Duration)>,
    /// The box of a hint does not answer.
    pub no_tick: bool,
    /// A hint is still seen this long after it closed.
    pub lingers: Duration,
    /// So many clicks on a hint's button are lost first.
    pub confirms_missed: usize,
    /// The user stops it at this time.
    pub stop_at: Option<Duration>,
}

/// A hint's box and button at 1920 × 1080: left, right, top and bottom.
const BOX: [f64; 4] = [874.0, 918.0, 607.0, 651.0];
const BUTTON: [f64; 4] = [779.0, 1140.0, 726.0, 789.0];
/// From sending the mouse somewhere to the press.
const HOVER: Duration = Duration::from_millis(40);
/// From pointing at a lock to the game taking the click.
const CLICK: Duration = Duration::from_millis(80);

#[derive(Default)]
pub struct Locks {
    pub locked: HashMap<u64, bool>,
    pub starred: HashSet<u64>,
    /// Each lock and star as last read.
    read: HashMap<u64, (bool, bool)>,
    /// Each with the time it is read.
    replies: Vec<(Duration, Reply)>,
    pub now: Duration,
    /// From a click to its reply being read.
    pub delay: Duration,
    pub faults: Faults,
    pub clicks: usize,
    /// When each hint not yet closed opens, and whether it is ticked.
    hints: Vec<(Duration, bool)>,
    /// Until when the hint closed last is still seen.
    lingers: Duration,
    /// See [`Locks::hinted`].
    hinted: (usize, usize, usize),
}

impl Locks {
    pub fn unlocked(guids: &[u64]) -> Self {
        Self {
            locked: guids.iter().map(|guid| (*guid, false)).collect(),
            ..Self::default()
        }
    }

    /// Gives the piece a star, and so a lock, as the game has it from before.
    pub fn star(&mut self, guid: u64) {
        self.locked.insert(guid, true);
        self.starred.insert(guid);
    }

    /// The lock's button: unlocking takes the star too.
    pub fn click(&mut self, guid: u64) {
        self.answer(guid, |locked, starred| (!locked, starred && !locked));
    }

    /// The star's button: a star locks the piece, and leaves it locked.
    pub fn click_star(&mut self, guid: u64) {
        self.answer(guid, |locked, starred| (locked || !starred, !starred));
    }

    /// Takes a click that turns the piece's lock and star into `change`'s.
    fn answer(&mut self, guid: u64, change: impl FnOnce(bool, bool) -> (bool, bool)) {
        let click = self.clicks;
        self.clicks += 1;
        self.now += CLICK;
        if self.faults.missed.contains(&click) {
            return;
        }
        let hints = self.faults.hints.iter().filter(|(by, _)| *by == click);
        self.hints
            .extend(hints.map(|(_, after)| (self.now + *after, false)));
        let was = (
            self.locked.get(&guid).copied().unwrap_or_default(),
            self.starred.contains(&guid),
        );
        self.read.entry(guid).or_insert(was);
        let (locked, starred) = change(was.0, was.1);
        self.locked.insert(guid, locked);
        if starred {
            self.starred.insert(guid);
        } else {
            self.starred.remove(&guid);
        }
        if self.faults.unread.contains(&click) {
            return;
        }
        let late = self.faults.late.iter().find(|(late, _)| *late == click);
        let delay = late.map_or(self.delay, |(_, delay)| *delay);
        self.send(guid, locked, self.now + delay);
    }

    /// Opens a hint, as one left open from before.
    pub fn open_hint(&mut self) {
        self.hints.push((self.now, false));
    }

    fn open(&self) -> Option<usize> {
        self.hints.iter().position(|(opens, _)| *opens <= self.now)
    }

    /// The hint open, which takes every click, key and wheel turn.
    pub fn hint(&self) -> Option<Hint> {
        let open = self.open().map(|open| Hint {
            unticked: !self.hints[open].1,
        });
        open.or((self.now < self.lingers).then_some(Hint { unticked: false }))
    }

    /// Whether a hint takes the click at `at`, which ticks its box, closes it
    /// or is lost.
    pub fn hint_takes(&mut self, at: (f64, f64)) -> bool {
        self.now += HOVER;
        let Some(open) = self.open() else {
            return false;
        };
        let on = |[left, right, top, bottom]: [f64; 4]| {
            (left..=right).contains(&(at.0 * 1920.0)) && (top..=bottom).contains(&(at.1 * 1080.0))
        };
        if on(BOX) {
            self.hints[open].1 ^= !self.faults.no_tick;
        } else if on(BUTTON) && self.faults.confirms_missed > 0 {
            self.faults.confirms_missed -= 1;
        } else if on(BUTTON) {
            self.lingers = self.now + self.faults.lingers;
            let (_, ticked) = self.hints.remove(open);
            self.hinted.0 += 1;
            self.hinted.1 += usize::from(ticked);
        } else {
            self.hinted.2 += 1;
        }
        true
    }

    /// The hints closed, those of them ticked, and the clicks lost to hints.
    pub fn hinted(&self) -> (usize, usize, usize) {
        self.hinted
    }

    /// Has a lock read at `at`, or after those before it.
    pub fn send(&mut self, guid: u64, locked: bool, at: Duration) {
        let at = self.replies.last().map_or(at, |(last, _)| at.max(*last));
        let starred = self.starred.contains(&guid);
        let last = self.read.insert(guid, (locked, starred));
        let reply = Reply {
            guid,
            locked,
            repeat: last.is_some_and(|(last, _)| last == locked),
            starred,
            star_lost: !starred && last.is_some_and(|(_, last)| last),
        };
        self.replies.push((at, reply));
    }

    pub fn next(&mut self, wait: Duration) -> Result<Option<Reply>, Stop> {
        self.check()?;
        let reply = take(&mut self.replies, &mut self.now, wait);
        self.check()?;
        Ok(reply)
    }

    /// Whether the user stopped it.
    pub fn check(&self) -> Result<(), Stop> {
        if self.faults.stop_at.is_some_and(|at| self.now >= at) {
            return Err(Stop::User);
        }
        match self.faults.stop_after {
            Some(last) if self.clicks > last => Err(Stop::User),
            _ => Ok(()),
        }
    }

    /// No reply is left for the next action to take for its own.
    pub fn all_read(&self) -> bool {
        self.replies.is_empty()
    }
}

/// The first of `queue` if it is read within `wait`, which moves `now` on.
pub fn take<T>(queue: &mut Vec<(Duration, T)>, now: &mut Duration, wait: Duration) -> Option<T> {
    let until = *now + wait;
    if queue.first().is_none_or(|(at, _)| *at > until) {
        *now = until;
        return None;
    }
    let (at, reply) = queue.remove(0);
    *now = (*now).max(at);
    Some(reply)
}
