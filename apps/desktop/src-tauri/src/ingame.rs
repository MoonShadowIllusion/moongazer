// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Actions in the game by simulated clicks: locking and starring artifacts, and
//! putting artifacts on a character.
//! Each click is checked by the server's reply that auto sync reads; the
//! clicks go only into the game's window while it is in front, and stop when
//! the user moves the mouse or presses the right button or Esc. The game runs
//! elevated, so the app has to as well (see `elevation`).

mod equip;
#[cfg(test)]
mod fake_locks;
mod layout;
mod lock;
mod screen;
mod shape;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, State};

use crate::capture::service::{AutoSync, GAME_PROCESSES, GameEvent, Phase};
use crate::win::input::{self, GameWindow};
use equip::{Fitting, Listed, Outfit, Piece};
use layout::{Bag, Wardrobe};
use lock::{Changed, Failed, Failure, Game, Key, Reply, Stop, Target, Want};
use screen::{Hint, Panels, Screen, Shapes, Shown};

/// Progress: a guid done, as text (guids pass 2^53).
const DONE_EVENT: &str = "ingame://done";
/// The end, `null` when all went well.
const FINISHED_EVENT: &str = "ingame://finished";
/// The same for putting artifacts on.
const EQUIP_DONE_EVENT: &str = "ingame://equip-done";
const EQUIP_FINISHED_EVENT: &str = "ingame://equip-finished";
/// For the game to come to the front, or the user to switch to it.
const FRONT_WAIT: Duration = Duration::from_secs(15);
/// How long a finished run waits for auto sync to store its changes; the
/// export alone may take up to 20 s.
const SAVE_WAIT: Duration = Duration::from_secs(30);
/// For the game to take the focus, and the user's hand to leave the mouse
/// after the click that started it.
const SETTLE: Duration = Duration::from_millis(1200);
/// How long a press lasts: the game misses one shorter than a frame.
const HOLD: Duration = Duration::from_millis(40);
/// From the mouse arriving to the press.
const HOVER: Duration = Duration::from_millis(40);
/// How often a wait looks at the stop keys.
const TICK: Duration = Duration::from_millis(30);
/// Between wheel notches: the game takes every one however fast they come,
/// and a gap lets a stop come through between them.
const WHEEL_GAP: Duration = Duration::from_millis(2);
/// How far the mouse may be from where it was put: absolute coordinates
/// round.
const CURSOR_SLACK: i32 = 2;
/// For the mouse to get where it was sent.
const ARRIVE_WAIT: Duration = Duration::from_millis(250);
/// Moves a drag makes on its way: the game follows a moving press.
const DRAG_STEPS: u32 = 8;

fn near((x, y): (i32, i32), (at_x, at_y): (i32, i32)) -> bool {
    (x - at_x).abs() <= CURSOR_SLACK && (y - at_y).abs() <= CURSOR_SLACK
}

/// The job running, which [`ingame_cancel`] stops.
#[derive(Default)]
pub struct Running(Mutex<Option<Arc<AtomicBool>>>);

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LockTarget {
    guid: String,
    lock: Option<bool>,
    /// The star it should end with, whatever `lock` says; with neither, the
    /// artifact is only selected.
    star: Option<bool>,
}

#[derive(Debug, Serialize)]
#[serde(tag = "kind", content = "message", rename_all = "camelCase")]
pub enum IngameError {
    /// The app does not run elevated.
    NotElevated,
    /// Auto sync is not reading this account in the game.
    NotReading,
    /// Another job runs.
    Busy,
    Invalid(String),
}

/// How a job ended, for the page.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct Finished {
    /// `null` when every target is done.
    failure: Option<&'static str>,
    /// Whether a lock or a star may be left changed.
    unsure: bool,
    /// The weapon or artifact it is of, as text; `null` when not known.
    changed: Option<String>,
    /// Whether that had a star, which may be gone.
    star: bool,
}

impl Finished {
    fn new(failed: Option<(&'static str, Changed)>) -> Self {
        let changed = failed.map_or(Changed::Nothing, |(_, changed)| changed);
        Self {
            failure: failed.map(|(failure, _)| failure),
            unsure: changed != Changed::Nothing,
            changed: match changed {
                Changed::Known(guid) | Changed::Star(guid) => Some(guid.to_string()),
                Changed::Nothing | Changed::Unknown => None,
            },
            star: matches!(changed, Changed::Star(_)),
        }
    }
}

fn parse_guid(text: &str) -> Result<u64, IngameError> {
    text.parse()
        .map_err(|_| IngameError::Invalid("not a guid".to_owned()))
}

/// Sets the lock or the star of each 5-star target in the game's bag. `order` is the
/// account's 5-star artifacts from the highest guid down, `total` all its
/// artifacts. Returns once the job runs; it reports by events.
#[tauri::command]
pub fn ingame_lock(
    app: AppHandle,
    sync: State<'_, AutoSync>,
    running: State<'_, Running>,
    uid: u32,
    order: Vec<String>,
    total: usize,
    targets: Vec<LockTarget>,
) -> Result<(), IngameError> {
    check_ready(&sync, uid)?;
    let order = order
        .iter()
        .map(|guid| parse_guid(guid))
        .collect::<Result<Vec<_>, _>>()?;
    let targets = targets
        .iter()
        .map(|target| {
            Ok(Target {
                guid: parse_guid(&target.guid)?,
                want: match (target.star, target.lock) {
                    (Some(star), _) => Want::Star(star),
                    (None, Some(lock)) => Want::Lock(lock),
                    (None, None) => Want::Select,
                },
            })
        })
        .collect::<Result<Vec<_>, IngameError>>()?;
    let cancel = claim(&running)?;
    let events = sync.watch_game();
    let handle = app.clone();
    std::thread::Builder::new()
        .name("moongazer-ingame".to_owned())
        .spawn(move || {
            let result = run_lock(&app, &events, &cancel, &order, total, &targets);
            tracing::info!(
                targets = targets.len(),
                failure = result
                    .as_ref()
                    .err()
                    .map_or("", |failed| failure_kind(&failed.failure)),
                "the in-game locking ended"
            );
            // An artifact located is there to be seen in the game.
            if result.is_err() || targets.iter().any(|target| target.want != Want::Select) {
                crate::background::show_main(&app);
            }
            // The run ends once its changes are in Moongazer's data, not
            // only in the game's.
            app.state::<AutoSync>().save_changes(SAVE_WAIT);
            let finished = Finished::new(
                result
                    .err()
                    .map(|failed| (failure_kind(&failed.failure), failed.changed)),
            );
            release(&app);
            let _ = app.emit(FINISHED_EVENT, finished);
        })
        .map_err(|err| {
            release(&handle);
            IngameError::Invalid(err.to_string())
        })?;
    Ok(())
}

/// The app elevated and auto sync reading this account in the game.
fn check_ready(sync: &AutoSync, uid: u32) -> Result<(), IngameError> {
    if !crate::win::grant::elevated() {
        return Err(IngameError::NotElevated);
    }
    let status = sync.status();
    let reading = status.phase == Phase::Connected
        && status.entered
        && status.account.as_ref().and_then(|account| account.uid) == Some(uid);
    if reading {
        Ok(())
    } else {
        Err(IngameError::NotReading)
    }
}

/// Takes the one job slot, or says another job has it.
fn claim(running: &Running) -> Result<Arc<AtomicBool>, IngameError> {
    let mut slot = running.0.lock().unwrap_or_else(|e| e.into_inner());
    if slot.is_some() {
        return Err(IngameError::Busy);
    }
    let cancel = Arc::new(AtomicBool::new(false));
    *slot = Some(cancel.clone());
    Ok(cancel)
}

fn release(app: &AppHandle) {
    *app.state::<Running>()
        .0
        .lock()
        .unwrap_or_else(|e| e.into_inner()) = None;
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ListedPiece {
    guid: String,
    group: u32,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EquipPiece {
    guid: String,
    slot: usize,
    list: Vec<ListedPiece>,
}

/// The pieces (at most one a slot, flower to circlet as 0 to 4, each with
/// its slot's pieces as the list shows them by level) to put on the
/// character that wields `weapon`. The grid is filtered by `element` (none
/// for the Traveler) and `weapon_type`, as the filter lists them, and should
/// show the character on card `card` of `cards`.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EquipOutfit {
    weapon: String,
    element: Option<usize>,
    weapon_type: usize,
    card: usize,
    cards: usize,
    pieces: Vec<EquipPiece>,
}

fn parse_outfit(outfit: &EquipOutfit, wardrobe: &Wardrobe) -> Result<Outfit, IngameError> {
    let pieces = outfit
        .pieces
        .iter()
        .map(|piece| {
            let list = piece
                .list
                .iter()
                .map(|listed| {
                    Ok(Listed {
                        guid: parse_guid(&listed.guid)?,
                        group: listed.group,
                    })
                })
                .collect::<Result<Vec<_>, IngameError>>()?;
            Ok(Piece {
                guid: parse_guid(&piece.guid)?,
                slot: piece.slot,
                list,
            })
        })
        .collect::<Result<Vec<_>, IngameError>>()?;
    let mut taken = [false; 5];
    let fits = outfit
        .element
        .is_none_or(|element| element < wardrobe.elements.len())
        && outfit.weapon_type < wardrobe.weapon_types.len()
        && pieces.iter().all(|piece| {
            piece.slot < taken.len() && !std::mem::replace(&mut taken[piece.slot], true)
        });
    if !fits {
        return Err(IngameError::Invalid("not an outfit".to_owned()));
    }
    Ok(Outfit {
        weapon: parse_guid(&outfit.weapon)?,
        element: outfit.element,
        weapon_type: outfit.weapon_type,
        card: outfit.card,
        cards: outfit.cards,
        pieces,
    })
}

/// Puts each outfit on its character in the game, in turn. Returns once the
/// job runs; it reports by events.
#[tauri::command]
pub fn ingame_equip(
    app: AppHandle,
    sync: State<'_, AutoSync>,
    running: State<'_, Running>,
    uid: u32,
    outfits: Vec<EquipOutfit>,
) -> Result<(), IngameError> {
    check_ready(&sync, uid)?;
    let wardrobe = Wardrobe::SIXTEEN_NINE;
    let outfits = outfits
        .iter()
        .map(|outfit| parse_outfit(outfit, &wardrobe))
        .collect::<Result<Vec<_>, IngameError>>()?;
    if outfits.is_empty() {
        return Err(IngameError::Invalid("no outfit".to_owned()));
    }
    let cancel = claim(&running)?;
    let events = sync.watch_game();
    let handle = app.clone();
    std::thread::Builder::new()
        .name("moongazer-ingame".to_owned())
        .spawn(move || {
            let result = run_equip(&app, &events, &cancel, &outfits);
            tracing::info!(
                outfits = outfits.len(),
                pieces = outfits
                    .iter()
                    .map(|outfit| outfit.pieces.len())
                    .sum::<usize>(),
                failure = result
                    .as_ref()
                    .err()
                    .map_or("", |failed| equip_failure_kind(&failed.failure)),
                "putting artifacts on in the game ended"
            );
            crate::background::show_main(&app);
            app.state::<AutoSync>().save_changes(SAVE_WAIT);
            let finished = Finished::new(
                result
                    .err()
                    .map(|failed| (equip_failure_kind(&failed.failure), failed.changed)),
            );
            release(&app);
            let _ = app.emit(EQUIP_FINISHED_EVENT, finished);
        })
        .map_err(|err| {
            release(&handle);
            IngameError::Invalid(err.to_string())
        })?;
    Ok(())
}

fn equip_failure_kind(failure: &equip::Failure) -> &'static str {
    use equip::Failure as F;
    match failure {
        F::Stopped(stop) => failure_kind(&Failure::Stopped(*stop)),
        F::NotCharacters => "notCharacters",
        F::NotGrid => "notGrid",
        F::Filtered => "filtered",
        F::NotSorted => "notSorted",
        F::NoReply => "noReply",
        F::Unexpected => "unexpected",
        F::Unknown => "unknown",
        F::CharacterNotFound => "characterNotFound",
        F::NotList => "notList",
        F::NotFound(_) => "notFound",
        F::NotPutOn(_) => "notPutOn",
    }
}

fn run_equip(
    app: &AppHandle,
    events: &Receiver<GameEvent>,
    cancel: &AtomicBool,
    outfits: &[Outfit],
) -> Result<(), equip::Failed> {
    let window = wait_for_game(cancel).map_err(|failed| match failed.failure {
        Failure::Stopped(stop) => equip::Failed::from(stop),
        _ => equip::Failed::from(Stop::Window),
    })?;
    let mut game = RealGame {
        window,
        cursor: None,
        events,
        cancel,
    };
    game.pause(SETTLE)?;
    while events.try_recv().is_ok() {}
    equip::run_all(&mut game, &Wardrobe::SIXTEEN_NINE, outfits, |guid| {
        let _ = app.emit(EQUIP_DONE_EVENT, guid.to_string());
    })
}

#[tauri::command]
pub fn ingame_cancel(running: State<'_, Running>) {
    if let Some(cancel) = &*running.0.lock().unwrap_or_else(|e| e.into_inner()) {
        cancel.store(true, Ordering::Relaxed);
    }
}

fn failure_kind(failure: &Failure) -> &'static str {
    match failure {
        Failure::Stopped(Stop::User) => "user",
        Failure::Stopped(Stop::Window) => "window",
        Failure::Stopped(Stop::Input) => "input",
        Failure::Stopped(Stop::Cancelled) => "cancelled",
        Failure::NotBag => "notBag",
        Failure::UnknownScreen => "unknownScreen",
        Failure::Covered => "covered",
        Failure::NotInOrder => "notInOrder",
        Failure::NoReply => "noReply",
        Failure::Unexpected => "unexpected",
        Failure::Unknown => "unknown",
        Failure::NotFound(_) => "notFound",
    }
}

/// Whether the window is 16:9, give or take a pixel's rounding.
fn sixteen_nine(window: &GameWindow) -> bool {
    window.width > 0 && (window.width * 9 - window.height * 16).abs() <= 16
}

fn run_lock(
    app: &AppHandle,
    events: &Receiver<GameEvent>,
    cancel: &AtomicBool,
    order: &[u64],
    total: usize,
    targets: &[Target],
) -> Result<(), Failed> {
    let window = wait_for_game(cancel)?;
    let mut game = RealGame {
        window,
        cursor: None,
        events,
        cancel,
    };
    game.pause(SETTLE)?;
    // Replies from before the first click are someone else's.
    while events.try_recv().is_ok() {}
    lock::run(
        &mut game,
        &Bag::SIXTEEN_NINE,
        order,
        total,
        targets,
        |guid| {
            let _ = app.emit(DONE_EVENT, guid.to_string());
        },
    )
}

/// Brings the game to the front and waits for it there; should Windows
/// refuse, the user can switch to it.
fn wait_for_game(cancel: &AtomicBool) -> Result<GameWindow, Failed> {
    GameWindow::bring_to_front(&GAME_PROCESSES);
    let until = Instant::now() + FRONT_WAIT;
    while Instant::now() < until {
        if cancel.load(Ordering::Relaxed) {
            return Err(Stop::Cancelled.into());
        }
        if let Some(window) = GameWindow::in_front(&GAME_PROCESSES) {
            if !sixteen_nine(&window) {
                return Err(Stop::Window.into());
            }
            return Ok(window);
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    Err(Stop::Window.into())
}

struct RealGame<'a> {
    window: GameWindow,
    /// Where this put the mouse last: elsewhere, the user moved it.
    cursor: Option<(i32, i32)>,
    events: &'a Receiver<GameEvent>,
    cancel: &'a AtomicBool,
}

impl RealGame<'_> {
    fn check(&self) -> Result<(), Stop> {
        if self.cancel.load(Ordering::Relaxed) {
            return Err(Stop::Cancelled);
        }
        if input::stop_pressed() {
            tracing::info!("in-game actions stop: a stop key is down");
            return Err(Stop::User);
        }
        if !self.window.still_in_front() {
            return Err(Stop::Window);
        }
        if let (Some(put), Some(now)) = (self.cursor, input::cursor())
            && !near(put, now)
        {
            tracing::info!(
                dx = now.0 - put.0,
                dy = now.1 - put.1,
                "in-game actions stop: the mouse moved"
            );
            return Err(Stop::User);
        }
        Ok(())
    }

    /// The next event `pick` takes, within `wait`; those before it are
    /// dropped. How long a reply took is logged: it depends on the PC's way
    /// of capturing.
    fn next_event<T>(
        &mut self,
        wait: Duration,
        pick: impl Fn(GameEvent) -> Option<T>,
    ) -> Result<Option<T>, Stop> {
        let start = Instant::now();
        loop {
            self.check()?;
            let left = wait.saturating_sub(start.elapsed());
            if left.is_zero() {
                return Ok(None);
            }
            match self.events.recv_timeout(left.min(TICK)) {
                Ok(event) => {
                    if let Some(picked) = pick(event) {
                        tracing::info!(
                            waited_ms = start.elapsed().as_millis(),
                            "in-game actions: a reply read"
                        );
                        return Ok(Some(picked));
                    }
                }
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return Ok(None),
            }
        }
    }

    /// Puts the mouse at a point given as fractions of the client area.
    fn point_at(&mut self, at: (f64, f64)) -> Result<(), Stop> {
        self.check()?;
        #[expect(
            clippy::cast_possible_truncation,
            reason = "a point inside the window, a few thousand pixels at most"
        )]
        let (x, y) = (
            (at.0 * f64::from(self.window.width)).round() as i32,
            (at.1 * f64::from(self.window.height)).round() as i32,
        );
        if !input::point_at(&self.window, x, y) {
            return Err(Stop::Input);
        }
        let at = (self.window.left + x, self.window.top + y);
        // Windows moves the mouse a moment after taking the input: until then
        // it is not the user who left it elsewhere. Taken and still not there,
        // the user's hand moved it.
        let until = Instant::now() + ARRIVE_WAIT;
        while !input::cursor().is_some_and(|now| near(now, at)) {
            if Instant::now() >= until {
                let now = input::cursor().unwrap_or_default();
                tracing::info!(
                    dx = now.0 - at.0,
                    dy = now.1 - at.1,
                    "in-game actions stop: the mouse did not arrive"
                );
                return Err(Stop::User);
            }
            std::thread::sleep(Duration::from_millis(5));
        }
        self.cursor = Some(at);
        self.pause(HOVER)
    }
}

impl Game for RealGame<'_> {
    fn click(&mut self, at: (f64, f64)) -> Result<(), Stop> {
        self.point_at(at)?;
        if !input::click(HOLD) {
            return Err(Stop::Input);
        }
        Ok(())
    }

    fn wheel(&mut self, at: (f64, f64), notches: i32) -> Result<(), Stop> {
        self.point_at(at)?;
        // One notch a message: the game scrolls one notch for any delta.
        for _ in 0..notches.unsigned_abs() {
            if !input::wheel(notches.signum()) {
                return Err(Stop::Input);
            }
            self.pause(WHEEL_GAP)?;
        }
        Ok(())
    }

    fn next_lock(&mut self, wait: Duration) -> Result<Option<Reply>, Stop> {
        self.next_event(wait, |event| match event {
            GameEvent::Locked {
                guid,
                locked,
                repeat,
                starred,
                star_lost,
            } => Some(Reply {
                guid,
                locked,
                repeat,
                starred,
                star_lost,
            }),
            GameEvent::Equipped { .. } => None,
        })
    }

    fn pause(&mut self, wait: Duration) -> Result<(), Stop> {
        let until = Instant::now() + wait;
        loop {
            self.check()?;
            let left = until.saturating_duration_since(Instant::now());
            if left.is_zero() {
                return Ok(());
            }
            std::thread::sleep(left.min(TICK));
        }
    }

    fn look(&mut self) -> Result<Screen, Stop> {
        self.check()?;
        let window = &self.window;
        let frame =
            crate::win::screen::capture(window.left, window.top, window.width, window.height)
                .ok_or(Stop::Input)?;
        let (screen, scores) = screen::read(&frame, &Bag::SIXTEEN_NINE.bar, &Shapes::GAME);
        if screen.shown != Shown::Artifacts || !screen.in_order {
            tracing::info!(
                width = window.width,
                height = window.height,
                shown = ?screen.shown,
                in_order = screen.in_order,
                scores = ?scores,
                seen = screen::seen(&frame),
                "the game does not show the artifacts in order"
            );
        }
        Ok(screen)
    }

    fn hint(&mut self) -> Result<Option<Hint>, Stop> {
        self.check()?;
        let window = &self.window;
        let frame =
            crate::win::screen::capture(window.left, window.top, window.width, window.height)
                .ok_or(Stop::Input)?;
        Ok(screen::read_hint(&frame))
    }

    fn crafted(&mut self) -> Result<Option<bool>, Stop> {
        self.check()?;
        let window = &self.window;
        let frame =
            crate::win::screen::capture(window.left, window.top, window.width, window.height)
                .ok_or(Stop::Input)?;
        let crafted = screen::read_crafted(&frame);
        if crafted.is_none() {
            tracing::info!(
                seen = screen::seen_details(&frame),
                "the bag's details show no piece"
            );
        }
        Ok(crafted)
    }

    fn press(&mut self, key: Key) -> Result<(), Stop> {
        self.check()?;
        let key = match key {
            Key::Bag => input::KEY_BAG,
            Key::Back => input::KEY_BACK,
            Key::Characters => input::KEY_CHARACTERS,
            Key::Open => input::KEY_OPEN,
            Key::Replace => input::KEY_REPLACE,
        };
        if !input::key(key) {
            return Err(Stop::Input);
        }
        // Back in the world the game puts the cursor in the middle itself.
        self.cursor = None;
        Ok(())
    }

    fn drag(&mut self, from: (f64, f64), to: (f64, f64)) -> Result<(), Stop> {
        self.point_at(from)?;
        if !input::press() {
            return Err(Stop::Input);
        }
        let moved = (1..=DRAG_STEPS).try_for_each(|step| {
            let part = f64::from(step) / f64::from(DRAG_STEPS);
            self.point_at((
                from.0 + (to.0 - from.0) * part,
                from.1 + (to.1 - from.1) * part,
            ))
        });
        // Let go whatever happened: held, the game would drag on.
        let released = input::release();
        moved?;
        if released { Ok(()) } else { Err(Stop::Input) }
    }
}

impl Fitting for RealGame<'_> {
    fn next_equip(&mut self, wait: Duration) -> Result<Option<Vec<u64>>, Stop> {
        self.next_event(wait, |event| match event {
            GameEvent::Equipped { guids } => Some(guids),
            GameEvent::Locked { .. } => None,
        })
    }

    fn panels(&mut self) -> Result<Panels, Stop> {
        self.check()?;
        let window = &self.window;
        let frame =
            crate::win::screen::capture(window.left, window.top, window.width, window.height)
                .ok_or(Stop::Input)?;
        let panels = screen::read_panels(&frame);
        if !panels.characters && !panels.inner() {
            tracing::info!(
                seen = screen::seen_panels(&frame),
                "the game does not show the character screen"
            );
        }
        Ok(panels)
    }
}
