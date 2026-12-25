// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Auto sync's supervisor: one thread that starts and stops the capture
//! mode, runs the decoding thread, works out the status the page and the
//! tray show, and saves snapshots. Everything that happens reaches it as an
//! [`Event`]; it never blocks on the capture itself.
//!
//! Timings follow Teyvat.me Capture's monitor (v1.17.28): restarts back off
//! from 3 s to 30 s, a capture silent for 60 s while the game runs is
//! restarted once, and a login counts as read while session traffic came in
//! the last 10 s.

use std::panic::AssertUnwindSafe;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use account::Export;
use account::delta::{self, Change};
use serde::Serialize;
use serde_json::Value;
use storage::Session;
use tauri::{AppHandle, Emitter, Manager};
use teyvatme_core::decode::KeyReport;
use teyvatme_protocol::KeyState;

use super::carry::{self, Carry};
use super::causes::Cause;
pub use super::decoder::GameEvent;
use super::decoder::{Account, Decoder, Exported};
use super::ipc::{Command, Report};
use super::link::Link;
#[cfg(target_os = "linux")]
use super::link::{LinkError, Start};
use super::now_ms;
use super::pack::Pack;
use super::settings::{self, Method};
use super::wish_keys::CredentialStore;
use super::wishes::{Reader, Refresh};
use super::worker::{self, Clocks, Input, Output};
use crate::snapshots;
use crate::wishes::{ArchiveSelection, DeleteArchiveResult};

/// The status, sent to the page whenever it changes.
pub const STATUS_EVENT: &str = "capture-status";
/// One more batch of changes since the login.
pub const CHANGE_EVENT: &str = "capture-change";
/// The batches since the login are gone (a new login, or sync stopped).
pub const CHANGES_CLEARED_EVENT: &str = "capture-changes-cleared";
/// A snapshot was saved, or the live point ended; the page reloads its
/// history.
pub const SAVED_EVENT: &str = "snapshots-changed";
/// A batch was stored while playing: its head row, the export now held.
pub const HEAD_EVENT: &str = "snapshot-head";

pub(crate) const GAME_PROCESSES: [&str; 2] = [CHINESE_CLIENT, "GenshinImpact.exe"];
const CHINESE_CLIENT: &str = "YuanShen.exe";

const TICK: Duration = Duration::from_secs(1);
/// How long a start with the app holds its elevation prompt back for the main
/// window to come to the front, and how often it looks. Asked for behind
/// another window, the prompt only flashes in the taskbar.
const FRONT_WAIT: Duration = Duration::from_secs(10);
const FRONT_CHECK: Duration = Duration::from_millis(100);
const GAME_SCAN: Duration = Duration::from_secs(2);
const RETRY_BASE: Duration = Duration::from_secs(3);
const RETRY_MAX: Duration = Duration::from_secs(30);
const SILENCE_LIMIT: Duration = Duration::from_secs(60);
/// Session traffic this recent means the game is being read.
const READING_TTL: u64 = 10_000;
/// Game traffic for this long with no login seen: the player was in the
/// game before sync started.
const IN_WORLD_GRACE: Duration = Duration::from_secs(8);
/// The login exchange still on the dispatch key this long: the session key
/// was lost.
const KEY_RECOVERY_GRACE: Duration = Duration::from_secs(30);
/// A login seen this long ago and still no key at all: the capture pack has
/// no dispatch key for this game version.
const NO_KEY_GRACE: Duration = Duration::from_secs(15);
/// ...but only once the server sent this many frames within one burst window
/// (see `worker`): a login's data is a few MB in thousands of frames, while a
/// game idling at its title screen sends almost nothing. Counting all frames
/// since the connection would read an idle title screen as "no key".
pub(super) const LOGIN_BURST_FRAMES: u64 = 300;
/// How long the capture mode gets to exit after a goodbye.
const EXIT_WAIT: Duration = Duration::from_secs(5);
/// How long an export for a snapshot may take (a key search can hold the
/// decoding thread for seconds).
const EXPORT_WAIT: Duration = Duration::from_secs(20);
/// A login not read this long after its key, with pktmon's real-time stream
/// missing writes from `MISSED_BEFORE_LOGIN` before the key on, lost packets
/// to the copies pktmon's components report: pktmon moves to the network
/// interfaces only.
const NARROW_AFTER: u64 = 30_000;
const MISSED_BEFORE_LOGIN: u64 = 15_000;
/// The game's frames since the capture started that show the raw sockets get
/// them: in Teyvat about 11 come a second, at a login thousands; the title
/// screen brings a few a minute.
const RAW_WORKS_FRAMES: u64 = 100;
/// How long the game may run with no such window before the compatible
/// capture leaves its raw sockets, or the panel suggests Npcap where pktmon
/// does not start: right after switching to them (the game was mid-login),
/// and otherwise (it may sit at the title screen a while).
const RAW_GRACE_AFTER_SWITCH: Duration = Duration::from_secs(60);
const RAW_GRACE: Duration = Duration::from_secs(180);

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Phase {
    #[default]
    Off,
    Starting,
    WaitingGame,
    WaitingLogin,
    Connected,
    Interrupted,
}

/// The capture mode's state, the first of the panel's steps.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Helper {
    #[default]
    Off,
    Starting,
    Running,
    /// The capture failed and is retried.
    Retrying,
    /// The capture mode exited without being asked.
    Exited,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Server {
    China,
    Global,
}

/// Something the user should know, at most one at a time.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Problem {
    /// The elevation prompt was answered no.
    Declined,
    /// This Windows account cannot run the app elevated, which the reading
    /// method takes.
    #[cfg(windows)]
    NoAdmin,
    /// The capture mode could not be started.
    LaunchFailed,
    /// The capture pack is missing or from another build.
    PackUnavailable,
    /// The capture mode exited without being asked.
    HelperExited,
    /// The decoding thread stopped on an error.
    DecoderStopped,
    /// The capture failed to start and is retried.
    CaptureFailed,
    /// The game was already past its login when sync started.
    AlreadyInGame,
    /// The login's session key could not be recovered, or its later messages
    /// cannot be read: log in again.
    KeyLost,
    /// No key at all for the game's login: the pack is older than the game.
    PackOutdated,
    /// The export left out entities the game data does not know.
    DataOutdated { left_out: String },
    /// Moved to another way of capturing (raw sockets, or pktmon on the
    /// network interfaces only); this login is likely lost.
    SwitchedToCompatible,
    /// Sync was stopped for an update that then failed to install.
    UpdateFailed,
    /// Capturing through Npcap was picked, and it is not installed.
    NpcapMissing,
    /// pktmon does not start on this PC, and the raw sockets in its place
    /// bring next to nothing of the game: Npcap is left.
    UseNpcap,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Status {
    pub phase: Phase,
    pub helper: Helper,
    /// The game client running, by its process name or its version.
    pub server: Option<Server>,
    /// The login's session key is held: the player is in Teyvat.
    pub entered: bool,
    pub account: Option<Account>,
    /// When this login's session key came (unix ms).
    pub login_at: Option<u64>,
    /// When reading stopped, for an interrupted sync (unix ms).
    pub lost_at: Option<u64>,
    /// The login's data has settled and was saved.
    pub settled: bool,
    pub saved_at: Option<u64>,
    pub compatible: bool,
    pub problem: Option<Problem>,
}

/// Where the sync thread answers a command that waits for it.
type Reply<T> = tokio::sync::oneshot::Sender<T>;

enum Event {
    Start,
    Stop,
    SaveNow,
    /// Stores what changed since the last snapshot, then answers.
    #[cfg(windows)]
    SaveChanges(Sender<()>),
    /// Stops sync before the app exits or updates; answers whether the
    /// capture mode exited.
    Shutdown(Sender<bool>),
    /// The update sync was stopped for did not install.
    UpdateFailed,
    /// Where the gear changes the game confirms go from now on.
    #[cfg(windows)]
    WatchGame(Sender<GameEvent>),
    /// Reading the wish history was turned on or off.
    WishAutoRead(bool),
    /// The user asked for an account's wish history to be read, every page
    /// with `true`.
    WishRefresh(u64, bool, Reply<Refresh>),
    /// The user gave a wish history link to read with; answers whether it had
    /// a key.
    WishLink(String, Reply<bool>),
    /// The user asked for the read under way to stop.
    WishCancel,
    /// The link of an account's key, to copy.
    WishCopyLink(u64, Reply<Option<String>>),
    /// An account to delete: its UID, the snapshots without one the list
    /// shows under it, and its settings. Serialized with wish reads, as
    /// DeleteWishArchive is.
    DeleteAccount(
        Option<u64>,
        Vec<i64>,
        Vec<String>,
        Reply<Result<bool, snapshots::SnapshotError>>,
    ),
    /// Serialized with scheduled reads, including links whose UID isn't known yet.
    DeleteWishArchive(
        ArchiveSelection,
        tokio::sync::oneshot::Sender<Result<DeleteArchiveResult, snapshots::SnapshotError>>,
    ),
    /// Another way of capturing was picked in the settings.
    Method(Method),
    /// Npcap was just installed: a failed capture retries now.
    #[cfg(windows)]
    NpcapInstalled,
    // The rest come from a run's own threads and name the run, so a late
    // event from a run that ended never touches the next one.
    Report(u64, Report),
    LinkClosed(u64),
    Decoded(u64, Output),
    DecoderGone {
        run: u64,
        panicked: bool,
    },
}

/// What changed between two exports of a login, and when the later one was
/// read (its own timestamp, unix ms). At most one every 15 s, and only when
/// something changed.
#[derive(Clone, Debug, Serialize)]
pub struct Batch {
    pub at: i64,
    pub changes: Vec<Change>,
}

/// A settled login's record: where its batches go and what the next one is
/// counted from.
struct Chain {
    /// The login snapshot's id; `None` when it could not be saved: the panel
    /// still lists changes, but none are stored.
    session: Option<i64>,
    /// The export the next batch is counted from, and its timestamp.
    last: Value,
    last_at: i64,
    /// `last` holds changes no snapshot does.
    unsaved: bool,
    /// Storing a batch failed (logged once per session).
    failed: bool,
    /// The account's challenge records its exports lack until the game
    /// sends them again (see carry.rs).
    carry: Carry,
    /// The messages that led to the changes the next batch stores: held on
    /// after a batch failed to store, as the next one counts its changes
    /// again.
    causes: Vec<Cause>,
}

/// What became of a batch.
#[derive(PartialEq, Eq)]
enum Appended {
    Stored(i64),
    /// There is no session to store it in.
    Unstored,
    /// The session's login snapshot was deleted meanwhile.
    Gone,
    Failed,
}

/// The managed state the commands reach the supervisor through.
pub struct AutoSync {
    events: Sender<Event>,
    status: Arc<Mutex<Status>>,
    batches: Arc<Mutex<Vec<Batch>>>,
    /// The main window, which elevation prompts belong to.
    #[cfg(windows)]
    pub owner: Option<isize>,
}

impl AutoSync {
    /// `owner` is the main window, which the elevation prompt belongs to.
    /// Taken on the main thread: the supervisor asking for it later could
    /// wait on a main thread that is waiting for the supervisor. `shown`: the
    /// window is, rather than the app starting into the tray.
    pub fn spawn(app: &AppHandle, owner: Option<isize>, shown: bool) -> Self {
        let (events, rx) = mpsc::channel();
        let status = Arc::new(Mutex::new(Status::default()));
        let batches = Arc::new(Mutex::new(Vec::new()));
        let mut supervisor = Supervisor::new(
            app.clone(),
            owner,
            events.clone(),
            rx,
            status.clone(),
            batches.clone(),
        );
        std::thread::Builder::new()
            .name("moongazer-sync".to_owned())
            .spawn(move || supervisor.run(shown))
            .expect("a thread can be started");
        Self {
            events,
            status,
            batches,
            #[cfg(windows)]
            owner,
        }
    }

    /// The gear changes the game confirms from now on, while the receiver
    /// lives; an earlier receiver gets no more.
    #[cfg(windows)]
    pub fn watch_game(&self) -> Receiver<GameEvent> {
        let (tap, rx) = mpsc::channel();
        let _ = self.events.send(Event::WatchGame(tap));
        rx
    }

    /// Stores what the game changed since the last snapshot, waiting up to
    /// `wait` for it.
    #[cfg(windows)]
    pub fn save_changes(&self, wait: Duration) {
        let (done, stored) = mpsc::channel();
        let _ = self.events.send(Event::SaveChanges(done));
        let _ = stored.recv_timeout(wait);
    }

    pub fn status(&self) -> Status {
        self.status
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    /// Stops sync and waits for the capture mode to exit; true when it did
    /// (or was not running).
    pub fn shutdown(&self) -> bool {
        let (reply, answer) = mpsc::channel();
        if self.events.send(Event::Shutdown(reply)).is_err() {
            return true;
        }
        answer
            .recv_timeout(EXPORT_WAIT + EXIT_WAIT + Duration::from_secs(1))
            .unwrap_or(false)
    }

    /// Says the update sync was stopped for did not install, so the panel
    /// tells why sync is off. Sync is not started again by itself: that
    /// would raise the elevation prompt out of nowhere.
    pub fn update_failed(&self) {
        self.send(Event::UpdateFailed);
    }

    pub fn set_wish_auto_read(&self, on: bool) {
        self.send(Event::WishAutoRead(on));
    }

    pub async fn refresh_wishes(&self, uid: u64, all: bool) -> Refresh {
        self.ask(|reply| Event::WishRefresh(uid, all, reply))
            .await
            .unwrap_or(Refresh::NoKey)
    }

    pub fn cancel_wish_read(&self) {
        self.send(Event::WishCancel);
    }

    pub async fn read_wish_link(&self, url: String) -> bool {
        self.ask(|reply| Event::WishLink(url, reply))
            .await
            .unwrap_or(false)
    }

    pub async fn delete_wish_archive(
        &self,
        selection: ArchiveSelection,
    ) -> Result<DeleteArchiveResult, snapshots::SnapshotError> {
        let (reply, answer) = tokio::sync::oneshot::channel();
        let stopped = || snapshots::SnapshotError::Storage("wish reader unavailable".into());
        self.events
            .send(Event::DeleteWishArchive(selection, reply))
            .map_err(|_| stopped())?;
        // A timeout after dispatch would incorrectly report failure for a committed delete.
        answer.await.map_err(|_| stopped())?
    }

    pub async fn wish_link(&self, uid: u64) -> Option<String> {
        self.ask(|reply| Event::WishCopyLink(uid, reply))
            .await
            .flatten()
    }

    /// Deletes an account on the sync thread, where wish reads start; false
    /// while one is under way or due.
    pub async fn delete_account(
        &self,
        uid: Option<u64>,
        snapshots: Vec<i64>,
        settings: Vec<String>,
    ) -> Result<bool, snapshots::SnapshotError> {
        let (reply, answer) = tokio::sync::oneshot::channel();
        let stopped = || snapshots::SnapshotError::Storage("wish reader unavailable".into());
        self.events
            .send(Event::DeleteAccount(uid, snapshots, settings, reply))
            .map_err(|_| stopped())?;
        answer.await.map_err(|_| stopped())?
    }

    /// Asks the sync thread. Its answer is waited for however long the
    /// thread is busy (an elevation prompt, say): one given up on would still
    /// be acted on later.
    async fn ask<T>(&self, event: impl FnOnce(Reply<T>) -> Event) -> Option<T> {
        let (reply, answer) = tokio::sync::oneshot::channel();
        self.events.send(event(reply)).ok()?;
        answer.await.ok()
    }

    pub fn set_method(&self, method: Method) {
        self.send(Event::Method(method));
    }

    #[cfg(windows)]
    pub fn npcap_installed(&self) {
        self.send(Event::NpcapInstalled);
    }

    fn send(&self, event: Event) {
        let _ = self.events.send(event);
    }
}

#[tauri::command]
pub fn capture_status(sync: tauri::State<'_, AutoSync>) -> Status {
    sync.status()
}

/// Every batch of changes since the login, oldest first (for a page that
/// loads after they came).
#[tauri::command]
pub fn capture_changes(sync: tauri::State<'_, AutoSync>) -> Vec<Batch> {
    sync.batches
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone()
}

#[tauri::command]
pub fn capture_start(sync: tauri::State<'_, AutoSync>) {
    sync.send(Event::Start);
}

#[tauri::command]
pub fn capture_stop(sync: tauri::State<'_, AutoSync>) {
    sync.send(Event::Stop);
}

#[tauri::command]
pub fn capture_save_now(sync: tauri::State<'_, AutoSync>) {
    sync.send(Event::SaveNow);
}

/// The capture backend inside the capture mode.
enum Capture {
    Starting,
    Running,
    Failed { retry_at: Instant },
}

#[derive(Clone, Copy, Debug, PartialEq)]
struct Game {
    chinese: bool,
    started_ms: Option<u64>,
    #[cfg(windows)]
    pid: u32,
}

#[cfg(windows)]
fn sync_game(current: Option<Game>, processes: &[crate::win::capture::Running]) -> Option<Game> {
    // Enumeration order may change. Keep the current process until it exits,
    // then use the oldest remaining client, even if the PID has been reused.
    processes
        .iter()
        .map(|p| Game {
            chinese: p.name == CHINESE_CLIENT,
            started_ms: p.started_ms,
            pid: p.pid,
        })
        .min_by_key(|game| {
            (
                Some(*game) != current,
                game.started_ms.unwrap_or(u64::MAX),
                game.pid,
            )
        })
}

/// Whether a login read at `login_at` from the Chinese client, or not, is
/// `game`'s: with two clients running, not always the followed one's.
fn login_is_of(game: Game, login_at: Option<u64>, chinese: Option<bool>) -> bool {
    chinese == Some(game.chinese)
        && login_at.is_some_and(|at| game.started_ms.is_none_or(|started| at >= started))
}

/// What a running sync holds; gone when sync is off.
struct Run {
    id: u64,
    link: Link,
    /// The capture mode runs as administrator.
    elevated: bool,
    decoder: Option<Sender<Input>>,
    clocks: Arc<Clocks>,
    last_frame: Arc<AtomicU64>,
    capture: Capture,
    failures: u32,
    /// Frames from before this time are not this game session's: set when
    /// the capture (re)starts and when the game closes.
    frames_from_ms: u64,
    /// The first frame of this game session, once one came.
    first_frame_ms: Option<u64>,
    silence_restarted: bool,
    /// When pktmon's real-time stream last said it missed writes (unix ms).
    missed_at: Option<u64>,
    /// pktmon delivered Wi-Fi frames: this capture is not narrowed.
    wifi: bool,
    /// Frames delivered this run.
    frames: Arc<AtomicU64>,
    raw: RawSockets,
}

/// What the raw sockets brought of the game this run.
#[derive(Default)]
struct RawSockets {
    /// They capture only because pktmon did not start.
    without_pktmon: bool,
    /// Since when their frames are counted, and how many had come by then:
    /// anew each grace, or a trickle would add up to enough. Kept through
    /// capture restarts: the silence watchdog's would otherwise start it over.
    quiet_since: Option<(Instant, u64)>,
    /// They brought the game's frames.
    works: bool,
    /// They had the game running for the grace and brought few of its frames.
    starved: bool,
}

impl RawSockets {
    /// Takes in the `frames` that came by `now`; `capturing` while the game
    /// runs and raw sockets capture.
    fn watch(&mut self, capturing: bool, frames: u64, now: Instant, grace: Duration) {
        if !capturing || self.works {
            self.quiet_since = None;
            self.starved = false;
            return;
        }
        let (since, before) = *self.quiet_since.get_or_insert((now, frames));
        if frames.saturating_sub(before) >= RAW_WORKS_FRAMES {
            self.works = true;
            self.starved = false;
        } else if now.saturating_duration_since(since) >= grace {
            self.starved = true;
            self.quiet_since = Some((now, frames));
        }
    }

    /// What to say of a game not read, `found` being what its frames say.
    /// In pktmon's place, few frames do not show a player already in the
    /// game, and Npcap is what is left once they stay few.
    fn judge(&self, found: Option<Problem>) -> Option<Problem> {
        if !self.without_pktmon || self.works {
            found
        } else if self.starved {
            Some(Problem::UseNpcap)
        } else {
            found.filter(|problem| *problem != Problem::AlreadyInGame)
        }
    }
}

struct Supervisor {
    app: AppHandle,
    owner: Option<isize>,
    events: Sender<Event>,
    rx: Receiver<Event>,
    shared: Arc<Mutex<Status>>,
    batches: Arc<Mutex<Vec<Batch>>>,
    status: Status,
    run: Option<Run>,
    /// The id the next run gets.
    next_run: u64,
    starting: bool,
    /// A start with the app waits for the window to be in front, until then.
    front_by: Option<Instant>,
    interrupted: bool,
    /// The game's server when an interrupted sync ended, still shown.
    lost_server: Option<Server>,
    /// How the settings say to capture; the three below are what `Auto`
    /// moved to on its own.
    method: Method,
    compatible: bool,
    /// pktmon captures on the network interfaces only.
    narrow: bool,
    /// The compatible capture reads pktmon's ETW path, not raw sockets.
    etw: bool,
    /// How long raw sockets get to show they bring the game's frames.
    raw_grace: Duration,
    game: Option<Game>,
    next_scan: Instant,
    /// The system's process list, read into the same buffer every scan.
    processes: Vec<u64>,
    key: Option<KeyReport>,
    /// When the key situation last changed.
    key_since: Instant,
    /// The login's later messages cannot be read.
    unreadable: bool,
    /// When a login was last seen going by.
    connection_at: Option<Instant>,
    chinese_client: Option<bool>,
    chain: Option<Chain>,
    wishes: Reader,
    game_tap: Option<Sender<GameEvent>>,
}

impl Supervisor {
    fn new(
        app: AppHandle,
        owner: Option<isize>,
        events: Sender<Event>,
        rx: Receiver<Event>,
        shared: Arc<Mutex<Status>>,
        batches: Arc<Mutex<Vec<Batch>>>,
    ) -> Self {
        let status = shared.lock().unwrap_or_else(|e| e.into_inner()).clone();
        Self {
            method: settings::capture_method(&app),
            compatible: settings::compatible_capture(&app),
            narrow: settings::narrow_capture(&app),
            etw: settings::etw_capture(&app),
            raw_grace: RAW_GRACE,
            game_tap: None,
            wishes: Reader::new(
                settings::wish_auto_read(&app),
                Box::new(CredentialStore::new(&app.config().identifier)),
            ),
            app,
            owner,
            events,
            rx,
            shared,
            batches,
            status,
            run: None,
            next_run: 0,
            starting: false,
            front_by: None,
            interrupted: false,
            lost_server: None,
            game: None,
            next_scan: Instant::now(),
            processes: Vec::new(),
            key: None,
            key_since: Instant::now(),
            unreadable: false,
            connection_at: None,
            chinese_client: None,
            chain: None,
        }
    }

    fn run(&mut self, shown: bool) {
        #[cfg(windows)]
        let resumed = crate::elevation::take_resume_sync(&self.app);
        #[cfg(target_os = "linux")]
        let resumed = None;
        if resumed == Some(false) {
            // The restart for sync did not make the app elevated: another
            // start would only restart it again.
            tracing::warn!("the app restarted for sync without administrator rights");
            self.status.problem = Some(Problem::LaunchFailed);
            self.publish();
        } else if resumed == Some(true) || settings::auto_start(&self.app) {
            if shown && self.start_asks() {
                self.front_by = Some(Instant::now() + FRONT_WAIT);
            } else {
                self.start();
            }
        }
        loop {
            let wait = self.front_by.map_or(TICK, |_| FRONT_CHECK);
            match self.rx.recv_timeout(wait) {
                Ok(event) => self.handle(event),
                Err(RecvTimeoutError::Timeout) => {}
                Err(RecvTimeoutError::Disconnected) => return,
            }
            if let Some(by) = self.front_by {
                let in_front = in_front(self.owner);
                if in_front || Instant::now() >= by {
                    tracing::info!(in_front, "starting sync with the app");
                    self.start();
                }
            }
            self.tick();
            self.publish();
        }
    }

    fn handle(&mut self, event: Event) {
        match event {
            Event::Start => self.start(),
            Event::Stop => {
                self.stop();
            }
            Event::SaveNow => self.save_now(),
            #[cfg(windows)]
            Event::SaveChanges(done) => {
                self.save(true);
                let _ = done.send(());
            }
            Event::Shutdown(reply) => {
                let exited = self.stop();
                let _ = reply.send(exited);
            }
            #[cfg(windows)]
            Event::WatchGame(tap) => self.game_tap = Some(tap),
            Event::UpdateFailed => {
                if self.run.is_none() {
                    self.status.problem = Some(Problem::UpdateFailed);
                }
            }
            Event::WishAutoRead(on) => self.wishes.set_on(on),
            Event::WishRefresh(uid, all, reply) => {
                let _ = reply.send(self.wishes.refresh(uid, all));
            }
            Event::WishLink(url, reply) => {
                let _ = reply.send(self.wishes.read_link(&url));
            }
            Event::WishCancel => self.wishes.cancel(),
            Event::DeleteAccount(uid, snapshots, settings, reply) => {
                let result = if self.wishes.has_pending_read() {
                    Ok(false)
                } else {
                    let storage = self.app.state::<snapshots::Storage>();
                    storage
                        .delete_account(uid, &snapshots, &settings)
                        .map(|gone| match gone {
                            Some(snapshots) => {
                                tracing::info!(snapshots, "account deleted");
                                if let Some(uid) = uid {
                                    self.wishes.forget(uid);
                                }
                                true
                            }
                            None => false,
                        })
                };
                let _ = reply.send(result);
            }
            Event::DeleteWishArchive(selection, reply) => {
                if !reply.is_closed() {
                    let result = if self.wishes.has_pending_read() {
                        Ok(DeleteArchiveResult::Reading)
                    } else {
                        self.app
                            .state::<snapshots::Storage>()
                            .delete_wish_archive(selection.uid, &selection.ordinary, &selection.ugc)
                            .map(|deleted| match deleted {
                                Some(true) => DeleteArchiveResult::Deleted,
                                Some(false) => DeleteArchiveResult::Changed,
                                None => DeleteArchiveResult::Reading,
                            })
                    };
                    let _ = reply.send(result);
                }
            }
            Event::WishCopyLink(uid, reply) => {
                let _ = reply.send(self.wishes.link(uid));
            }
            Event::Method(method) => {
                if self.method != method {
                    tracing::info!(?method, "capture method picked");
                    self.method = method;
                    match &self.run {
                        Some(run) if self.helper_mismatch(run.elevated) => {
                            self.replace_helper();
                        }
                        Some(_) => self.forget_login(),
                        None => {}
                    }
                }
            }
            #[cfg(windows)]
            Event::NpcapInstalled => {
                if let Some(run) = &mut self.run
                    && let Capture::Failed { retry_at } = &mut run.capture
                {
                    *retry_at = Instant::now();
                }
            }
            Event::Report(run, report) if self.is_current(run) => self.on_report(report),
            Event::LinkClosed(run) if self.is_current(run) => self.on_link_closed(),
            Event::Decoded(run, output) if self.is_current(run) => self.on_decoded(output),
            Event::DecoderGone { run, panicked } if self.is_current(run) => {
                if panicked {
                    tracing::error!("decoding stopped on an error");
                    self.status.problem = Some(Problem::DecoderStopped);
                    self.end_run(true);
                }
            }
            Event::Report(..)
            | Event::LinkClosed(_)
            | Event::Decoded(..)
            | Event::DecoderGone { .. } => {}
        }
    }

    fn is_current(&self, run: u64) -> bool {
        self.run.as_ref().is_some_and(|current| current.id == run)
    }

    /// Whether a start now raises the elevation prompt, or on Windows
    /// restarts the app elevated, which may raise it.
    fn start_asks(&self) -> bool {
        #[cfg(windows)]
        return self.needs_elevation() && !crate::win::grant::elevated();
        #[cfg(target_os = "linux")]
        return self.needs_elevation();
    }

    /// Whether the running capture mode lacks the rights the method takes or,
    /// on Linux, has more than it takes. On Windows it has the app's.
    fn helper_mismatch(&self, elevated: bool) -> bool {
        let needs = self.needs_elevation();
        if cfg!(windows) {
            needs && !elevated
        } else {
            needs != elevated
        }
    }

    /// Starts the capture mode, elevated when `elevated` (Linux asks polkit).
    #[cfg(target_os = "linux")]
    fn open_link(
        &self,
        elevated: bool,
        deliver: impl FnMut(Option<Report>) + Send + 'static,
    ) -> Result<Link, Problem> {
        let way = if elevated {
            Start::Elevated
        } else {
            Start::Plain
        };
        Link::open(self.owner, way, deliver).map_err(|err| match err {
            LinkError::Declined => {
                tracing::info!("the elevation prompt was declined");
                Problem::Declined
            }
            LinkError::Failed(err) => {
                tracing::error!(error = %format!("{err:#}"), "starting the capture mode failed");
                Problem::LaunchFailed
            }
        })
    }

    /// Starts the capture mode with the app's rights.
    #[cfg(windows)]
    fn open_link(
        &self,
        _elevated: bool,
        deliver: impl FnMut(Option<Report>) + Send + 'static,
    ) -> Result<Link, Problem> {
        Link::open(deliver).map_err(|err| {
            tracing::error!(error = %format!("{err:#}"), "starting the capture mode failed");
            Problem::LaunchFailed
        })
    }

    fn start(&mut self) {
        // Whoever starts, the one that waited is done.
        self.front_by = None;
        if self.run.is_some() {
            return;
        }
        self.interrupted = false;
        self.clear_login();
        self.status.problem = None;
        self.starting = true;
        self.publish();

        let elevated = self.needs_elevation();
        // On Windows only the whole app runs elevated, and the capture mode
        // gets its rights: the app restarts elevated and syncs from there.
        #[cfg(windows)]
        if elevated && !crate::win::grant::elevated() {
            if let Err(err) = crate::elevation::restart_for_sync(&self.app) {
                self.starting = false;
                self.status.problem = Some(match err {
                    crate::elevation::ElevationError::Declined => {
                        tracing::info!("the elevation prompt was declined");
                        Problem::Declined
                    }
                    crate::elevation::ElevationError::Unavailable => Problem::NoAdmin,
                    err => {
                        tracing::error!(error = ?err, "restarting the app elevated failed");
                        Problem::LaunchFailed
                    }
                });
            }
            return;
        }

        let pack = match Pack::built_in() {
            Ok(pack) => pack,
            Err(err) => {
                tracing::error!(error = %format!("{err:#}"), "the capture pack is unusable");
                self.starting = false;
                self.status.problem = Some(Problem::PackUnavailable);
                return;
            }
        };
        let id = self.next_run;
        self.next_run += 1;
        let clocks = Arc::new(Clocks::default());
        super::map_live::live().reset();
        let decoder = self.spawn_decoder(id, Decoder::new(pack), clocks.clone());
        let last_frame = Arc::new(AtomicU64::new(0));
        let frame_count = Arc::new(AtomicU64::new(0));
        let deliver = {
            let events = self.events.clone();
            let frames = decoder.clone();
            let last_frame = last_frame.clone();
            let frame_count = frame_count.clone();
            move |report: Option<Report>| match report {
                Some(Report::Frame(frame)) => {
                    let at_ms = now_ms();
                    last_frame.store(at_ms, Ordering::Relaxed);
                    frame_count.fetch_add(1, Ordering::Relaxed);
                    // Gone only after decoding stopped, which the supervisor
                    // hears about on its own.
                    let _ = frames.send(Input::Frame(frame, at_ms));
                }
                Some(Report::Log(line)) => tracing::info!(line = %line, "capture mode"),
                Some(report) => {
                    let _ = events.send(Event::Report(id, report));
                }
                None => {
                    let _ = events.send(Event::LinkClosed(id));
                }
            }
        };
        let mut link = match self.open_link(elevated, deliver) {
            Ok(link) => link,
            Err(problem) => {
                self.starting = false;
                self.status.problem = Some(problem);
                return;
            }
        };
        self.starting = false;
        #[cfg(windows)]
        let elevated = crate::win::grant::elevated();
        let started = link.send(&self.start_command());
        self.run = Some(Run {
            id,
            link,
            elevated,
            decoder: Some(decoder),
            clocks,
            last_frame,
            capture: Capture::Starting,
            failures: 0,
            frames_from_ms: now_ms(),
            first_frame_ms: None,
            silence_restarted: false,
            missed_at: None,
            wifi: false,
            frames: frame_count,
            raw: RawSockets::default(),
        });
        if started.is_err() {
            // The pipe broke already: the reader reports the closed link.
            tracing::warn!("the start command did not get through");
        }
        self.key = None;
        self.unreadable = false;
        self.connection_at = None;
        self.game = None;
        self.raw_grace = RAW_GRACE;
        self.next_scan = Instant::now();
    }

    fn spawn_decoder(&self, run: u64, decoder: Decoder, clocks: Arc<Clocks>) -> Sender<Input> {
        let (input, rx) = mpsc::channel();
        let events = self.events.clone();
        let spawned = std::thread::Builder::new()
            .name(worker::THREAD_NAME.to_owned())
            .spawn(move || {
                let out = |output| {
                    let _ = events.send(Event::Decoded(run, output));
                };
                let result = std::panic::catch_unwind(AssertUnwindSafe(|| {
                    worker::run(decoder, &rx, &clocks, out);
                }));
                let _ = events.send(Event::DecoderGone {
                    run,
                    panicked: result.is_err(),
                });
            });
        if spawned.is_err() {
            let _ = self.events.send(Event::DecoderGone {
                run,
                panicked: true,
            });
        }
        input
    }

    /// Stops sync on request: saves what changed since the last snapshot,
    /// then lets the capture mode go. True when it exited.
    fn stop(&mut self) -> bool {
        self.front_by = None;
        if self.run.is_none() {
            self.interrupted = false;
            self.status.problem = None;
            return true;
        }
        self.save(true);
        self.end_run(false)
    }

    /// Ends the running sync. `interrupted` when it was not asked for.
    fn end_run(&mut self, interrupted: bool) -> bool {
        let Some(run) = self.run.take() else {
            return true;
        };
        self.end_chain();
        if interrupted {
            self.interrupted = true;
            self.lost_server = self.server();
            self.status.lost_at =
                Some(run.clocks.session_traffic.load(Ordering::Relaxed)).filter(|&at| at != 0);
        } else {
            self.interrupted = false;
            self.status.problem = None;
            self.clear_login();
        }
        self.wishes.new_login();
        super::map_live::live().set_active(false);
        super::map_live::live().reset();
        // Dropping the input ends the decoding thread.
        drop(run.decoder);
        let exited = run.link.close(EXIT_WAIT);
        if !exited {
            tracing::warn!("the capture mode did not exit in time");
        }
        self.key = None;
        self.game = None;
        exited
    }

    /// Forgets the login shown in the panel.
    fn clear_login(&mut self) {
        self.end_chain();
        self.status.account = None;
        self.status.login_at = None;
        self.status.lost_at = None;
        self.status.settled = false;
        self.batches
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clear();
        let _ = self.app.emit(CHANGES_CLEARED_EVENT, ());
    }

    fn on_link_closed(&mut self) {
        let Some(run) = &self.run else {
            return;
        };
        let code = run.link.exit_code();
        tracing::warn!(exit_code = ?code, "the capture mode went away");
        self.save(true);
        self.status.problem = Some(Problem::HelperExited);
        self.end_run(true);
    }

    fn on_report(&mut self, report: Report) {
        let Some(run) = &mut self.run else {
            return;
        };
        match report {
            Report::Started { without_pktmon } => {
                run.capture = Capture::Running;
                run.raw.without_pktmon = without_pktmon;
                run.failures = 0;
                run.frames_from_ms = now_ms();
                run.first_frame_ms = None;
                if matches!(
                    self.status.problem,
                    Some(Problem::CaptureFailed | Problem::NpcapMissing)
                ) {
                    self.status.problem = None;
                }
            }
            Report::Failed(reason) => {
                let wait = RETRY_BASE
                    .saturating_mul(1 << run.failures.min(4))
                    .min(RETRY_MAX);
                run.failures += 1;
                tracing::warn!(reason = %reason, retry_in = ?wait, "capture failed");
                run.capture = Capture::Failed {
                    retry_at: Instant::now() + wait,
                };
                self.status.problem = Some(
                    if self.method == Method::Npcap && !super::backend::npcap_installed() {
                        Problem::NpcapMissing
                    } else {
                        Problem::CaptureFailed
                    },
                );
            }
            Report::Merged => {
                tracing::warn!("merged datagrams on the real-time stream");
                self.switch_to_compatible();
            }
            Report::Missed(_) => run.missed_at = Some(now_ms()),
            Report::Wifi => {
                run.wifi = true;
                if self.narrow {
                    self.widen();
                }
            }
            Report::Hello { .. } | Report::Frame(_) | Report::Log(_) => {}
        }
    }

    fn on_decoded(&mut self, output: Output) {
        match output {
            Output::Key(report) => {
                // The connection time counts from this login's session key.
                // Without it the next login is not settled yet, whatever the
                // last one was; a batch says the last one goes on after all.
                if report.state != KeyState::Session {
                    self.status.login_at = None;
                    self.status.settled = false;
                } else if self.status.login_at.is_none() {
                    self.status.login_at = Some(now_ms());
                }
                self.key = Some(report);
                self.key_since = Instant::now();
            }
            Output::Unreadable(unreadable) => self.unreadable = unreadable,
            Output::Connection => self.connection_at = Some(Instant::now()),
            // Who logged in is known again once the new login settles; its
            // session key came already.
            Output::NewLogin => {
                self.wishes.new_login();
                let login_at = self.status.login_at;
                self.clear_login();
                self.status.login_at = login_at;
            }
            Output::ChineseClient(chinese) => self.chinese_client = Some(chinese),
            Output::OneWay => {
                tracing::warn!("the capture delivered only this PC's sends");
                self.switch_to_compatible();
            }
            Output::Settled(exported) => {
                self.status.settled = true;
                self.on_settled(exported);
            }
            Output::Ended(exported) => self.store(exported, true),
            // The decoding thread batches only a settled login's changes.
            Output::Batch(exported) => {
                self.status.settled = true;
                self.on_batch(exported);
            }
            Output::ExportFailed => tracing::error!("an export failed"),
            Output::Wish(events, uid) => self.wishes.forward(events, uid),
            Output::LiveWishes(wishes, uid) => self.wishes.made(&self.app, &wishes, uid),
            Output::Game(events) => {
                if let Some(tap) = &self.game_tap {
                    let gone = events.into_iter().any(|event| tap.send(event).is_err());
                    if gone {
                        self.game_tap = None;
                    }
                }
            }
        }
    }

    /// Moves to the compatible capture for good. The login under way was
    /// likely lost with the frames that went missing.
    fn switch_to_compatible(&mut self) {
        if self.compatible || self.method != Method::Auto {
            return;
        }
        self.compatible = true;
        self.raw_grace = RAW_GRACE_AFTER_SWITCH;
        settings::set_compatible_capture(&self.app, true);
        self.status.problem = Some(Problem::SwitchedToCompatible);
        self.restart_capture();
    }

    /// Moves pktmon to the network interfaces for good: this PC lost a login
    /// to the copies the components stacked on them report. That login is
    /// lost; its key is forgotten, so the panel asks for the next one.
    fn switch_to_narrow(&mut self) {
        tracing::warn!(
            "the login lost packets pktmon could not write; capturing on interfaces only"
        );
        self.narrow = true;
        settings::set_narrow_capture(&self.app, true);
        self.forget_login();
    }

    /// Back to every data source for good: this PC's frames came from Wi-Fi,
    /// where a capture on the interfaces only gets nothing outbound.
    fn widen(&mut self) {
        tracing::warn!("Wi-Fi frames on a narrowed capture; capturing on every data source again");
        self.narrow = false;
        settings::set_narrow_capture(&self.app, false);
        self.forget_login();
    }

    /// Moves the compatible capture to pktmon's ETW path for good: this PC's
    /// raw sockets got almost none of the game's packets (2026-12-01: a PC
    /// that merges incoming UDP, where they got none for minutes in game).
    /// The ETW path loses a few percent there, unreported, but reads.
    fn switch_to_etw(&mut self) {
        tracing::warn!(
            "the raw sockets got almost none of the game's frames; capturing through pktmon's ETW path"
        );
        self.etw = true;
        settings::set_etw_capture(&self.app, true);
        self.forget_login();
    }

    /// Watches what the raw sockets bring. True when the compatible capture is
    /// to leave them for pktmon's ETW path.
    fn raw_starved(&mut self, now: Instant) -> bool {
        let compatible = self.compatible_now() && !self.etw;
        let game_running = self.game.is_some();
        let grace = self.raw_grace;
        let Some(run) = &mut self.run else {
            return false;
        };
        // Whether raw sockets capture is known again once it started.
        if matches!(run.capture, Capture::Starting) {
            return false;
        }
        let capturing = game_running && (compatible || run.raw.without_pktmon);
        let frames = run.frames.load(Ordering::Relaxed);
        run.raw.watch(capturing, frames, now, grace);
        compatible && run.raw.starved && matches!(run.capture, Capture::Running)
    }

    /// Restarts the capture and drops the login under way, which the panel
    /// then asks the player to make again.
    fn forget_login(&mut self) {
        self.key = None;
        self.connection_at = None;
        self.status.login_at = None;
        self.status.problem = Some(Problem::SwitchedToCompatible);
        if let Some(run) = &mut self.run {
            // The next capture, another way, says anew. Until it starts, frames
            // from before it do not show a player already in the game.
            run.raw.without_pktmon = false;
            run.first_frame_ms = None;
        }
        self.restart_capture();
    }

    /// Whether raw sockets (or the ETW path after them) capture now.
    fn compatible_now(&self) -> bool {
        match self.method {
            Method::Auto => self.compatible,
            Method::Compatible => true,
            Method::Pktmon | Method::Npcap => false,
        }
    }

    fn start_command(&self) -> Command {
        Command::Start {
            compatible: self.compatible_now(),
            narrow: self.narrow,
            etw: self.etw,
            npcap: self.method == Method::Npcap,
        }
    }

    fn needs_elevation(&self) -> bool {
        needs_elevation(self.method, super::backend::npcap_admin_only)
    }

    /// Starts another capture mode in place of the running one, whose rights
    /// are not what the method just picked takes. This can ask for elevation,
    /// so only the user's own pick leads here.
    fn replace_helper(&mut self) {
        self.stop();
        self.start();
        if self.run.is_some() {
            self.status.problem = Some(Problem::SwitchedToCompatible);
        }
    }

    /// Has the running capture mode capture anew. One without the rights that
    /// takes by now (Npcap installed again, for administrators only) ends
    /// sync instead: a retry never raises an elevation prompt, the user's
    /// next start does.
    fn restart_capture(&mut self) {
        if self.run.as_ref().is_some_and(|run| !run.elevated) && self.needs_elevation() {
            self.stop();
            self.status.problem = Some(Problem::Declined);
            return;
        }
        let command = self.start_command();
        if let Some(run) = &mut self.run {
            run.capture = Capture::Starting;
            let _ = run.link.send(&command);
        }
    }

    /// This login lost packets to pktmon's missed writes (see `NARROW_AFTER`),
    /// on a capture that is not narrowed yet and has seen no Wi-Fi frames.
    fn lost_to_missed_writes(&self) -> bool {
        let Some(run) = &self.run else {
            return false;
        };
        matches!(run.capture, Capture::Running)
            && !self.compatible_now()
            && self.method != Method::Npcap
            && !self.narrow
            && !run.wifi
            && !self.status.settled
            && login_lost(self.status.login_at, run.missed_at, now_ms())
    }

    fn save_now(&mut self) {
        self.save(false);
    }

    /// Asks the decoding thread for an export and stores it; with
    /// `only_if_changed`, only when it differs from the last one stored.
    fn save(&mut self, only_if_changed: bool) {
        let Some(input) = self.run.as_ref().and_then(|run| run.decoder.as_ref()) else {
            return;
        };
        let (reply, answer) = mpsc::channel();
        // During a session store() tells by our own diff: upstream's, which
        // the decoding thread uses, leaves some sections out.
        let ask = Input::Export {
            only_if_changed: only_if_changed && self.chain.is_none(),
            reply,
        };
        if input.send(ask).is_err() {
            return;
        }
        match answer.recv_timeout(EXPORT_WAIT) {
            Ok(Some(exported)) => self.store(exported, only_if_changed),
            Ok(None) => {}
            Err(_) => tracing::warn!("no export came in time"),
        }
    }

    /// A settled login's first export: saved as its login snapshot, it starts
    /// the session the login's batches go to.
    fn on_settled(&mut self, exported: Exported) {
        self.end_chain();
        let mut carry = self.carry_for(exported.account.uid);
        let Some((export, json)) = parse(self.take(exported), &carry) else {
            return;
        };
        carry.extend(carry::held(&export.value));
        let saved = self.save_snapshot(&export, &json, Some(Session::New));
        self.chain = Some(Chain {
            session: saved.as_ref().and_then(|saved| saved.session),
            last_at: taken_at(&export),
            last: export.value,
            unsaved: saved.is_none(),
            failed: false,
            carry,
            causes: Vec::new(),
        });
        self.app.state::<snapshots::Storage>().forget_old_causes();
    }

    /// The account's last challenge records and shop, from its newest kept exports.
    /// Exports carry them on once they are found, so only the first few
    /// are read: an account that never had them costs no more.
    fn carry_for(&self, uid: Option<u32>) -> Carry {
        const LOOKBACK: usize = 10;
        let mut carry = Carry::new();
        let Some(uid) = uid else {
            return carry;
        };
        let storage = self.app.state::<snapshots::Storage>();
        for raw in storage.kept_exports(u64::from(uid)).take(LOOKBACK) {
            let Ok(export) = serde_json::from_slice::<Value>(&raw) else {
                continue;
            };
            if carry::gather(&mut carry, &export) {
                break;
            }
        }
        carry
    }

    /// An export while playing: what changed since the last one is stored as
    /// a batch, and the export is what the page shows.
    fn on_batch(&mut self, mut exported: Exported) {
        let Some(chain) = &mut self.chain else {
            return;
        };
        let Some((export, json)) = parse(std::mem::take(&mut exported.json), &chain.carry) else {
            return;
        };
        chain.carry.extend(carry::held(&export.value));
        let at = taken_at(&export);
        // Queued while a snapshot took a later export.
        if at <= chain.last_at {
            return;
        }
        let changes = delta::diff(&chain.last, &export.value);
        if changes.is_empty() {
            return;
        }
        // Only here: the messages of an export that changed nothing stored go
        // with it. So do those of one a save overtook (rare): the save stored
        // their changes in its own batch, without them.
        chain.causes.append(&mut exported.causes);
        let unsaved = match self.append(at, &export, &changes) {
            Appended::Stored(batch) => {
                let storage = self.app.state::<snapshots::Storage>();
                if let Some(head) = storage.set_live(batch, json) {
                    let _ = self.app.emit(HEAD_EVENT, head);
                }
                true
            }
            Appended::Gone => {
                // This export starts a new session in its place.
                self.app.state::<snapshots::Storage>().clear_live();
                let saved = self.save_snapshot(&export, &json, Some(Session::New));
                if let Some(chain) = &mut self.chain {
                    chain.session = saved.as_ref().and_then(|saved| saved.session);
                    chain.failed = false;
                }
                saved.is_none()
            }
            Appended::Unstored => true,
            // The next batch counts these changes again.
            Appended::Failed => return,
        };
        self.show(at, changes);
        if let Some(chain) = &mut self.chain {
            chain.last = export.value;
            chain.last_at = at;
            chain.unsaved = unsaved;
        }
    }

    /// Saves an export as a snapshot. One that looks wrong next to its
    /// account's last snapshot is saved marked for review.
    /// During a session, what changed since its last batch is stored first,
    /// as a batch at the snapshot's time, and the snapshot joins the session.
    /// With `only_if_changed`, nothing is saved when nothing changed since
    /// the last snapshot.
    fn store(&mut self, mut exported: Exported, only_if_changed: bool) {
        // Another account's login, taken before its NewLogin got here, is
        // not part of the session under way.
        let shown = self.status.account.as_ref().and_then(|account| account.uid);
        if self.chain.is_some() && exported.account.uid.is_some_and(|uid| Some(uid) != shown) {
            self.end_chain();
        }
        let mut causes = std::mem::take(&mut exported.causes);
        let json = self.take(exported);
        let none = Carry::new();
        let carry = self.chain.as_ref().map_or(&none, |chain| &chain.carry);
        let Some((export, json)) = parse(json, carry) else {
            return;
        };
        if let Some(chain) = &mut self.chain {
            chain.carry.extend(carry::held(&export.value));
        }
        let at = taken_at(&export);
        let mut session = None;
        // The changes since the last batch, and whether storing them failed.
        let mut pending = None;
        if let Some(chain) = &mut self.chain {
            // One queued while a snapshot took a later export holds nothing new.
            if only_if_changed && at <= chain.last_at {
                return;
            }
            let changes = delta::diff(&chain.last, &export.value);
            if only_if_changed && changes.is_empty() && !chain.unsaved {
                return;
            }
            session = chain.session.map(Session::Of);
            if !changes.is_empty() {
                chain.causes.append(&mut causes);
                let failed = self.append(at, &export, &changes) == Appended::Failed;
                pending = Some((changes, failed));
            }
        }
        let saved = self.save_snapshot(&export, &json, session);
        if saved.is_none() && pending.as_ref().is_some_and(|(_, failed)| *failed) {
            // Stored nowhere: the next batch counts these changes again.
            return;
        }
        if let Some((changes, _)) = pending {
            self.show(at, changes);
        }
        if let Some(chain) = &mut self.chain {
            if let Some(saved) = &saved {
                // Its login snapshot deleted, the session ended: this started the next.
                if saved.session != chain.session {
                    chain.session = saved.session;
                    chain.failed = false;
                }
                chain.unsaved = false;
                // The snapshot holds the changes a failed batch left.
                chain.causes.clear();
            }
            chain.last = export.value;
            chain.last_at = at;
        }
        // The snapshot holds what the live point did. Without one saved, the
        // page reads the history again to stop showing the head as live.
        let cleared = self.app.state::<snapshots::Storage>().clear_live();
        if cleared && !saved.is_some_and(|saved| saved.saved) {
            let _ = self.app.emit(SAVED_EVENT, ());
        }
    }

    /// A whole export's account and what it left out go to the panel; its text.
    fn take(&mut self, exported: Exported) -> String {
        if exported.account.uid.is_some() {
            self.status.account = Some(exported.account);
        }
        match exported.left_out {
            Some(left_out) => {
                // Reasons and counts only, once per change. Entities the game
                // data does not know mean the pack is older than the game.
                if !matches!(&self.status.problem, Some(Problem::DataOutdated { left_out: was }) if *was == left_out)
                {
                    tracing::warn!(left_out = %left_out, "the export left entities out");
                }
                self.status.problem = Some(Problem::DataOutdated { left_out });
            }
            None => {
                if matches!(self.status.problem, Some(Problem::DataOutdated { .. })) {
                    self.status.problem = None;
                }
            }
        }
        exported.json
    }

    /// Saves an export as a snapshot of `session`; `None` when that failed.
    fn save_snapshot(
        &mut self,
        export: &Export,
        json: &str,
        session: Option<Session>,
    ) -> Option<snapshots::Captured> {
        let storage = self.app.state::<snapshots::Storage>();
        let captured = snapshots::import_capture(&storage, export, json, session)?;
        if captured.saved {
            self.status.saved_at = Some(now_ms());
            let _ = self.app.emit(SAVED_EVENT, ());
        }
        Some(captured)
    }

    /// Stores a batch of the session's changes, which lead to `export`.
    fn append(&mut self, at: i64, export: &Export, changes: &[Change]) -> Appended {
        let Some(chain) = &mut self.chain else {
            return Appended::Unstored;
        };
        let Some(session) = chain.session else {
            chain.causes.clear();
            return Appended::Unstored;
        };
        let causes = (!chain.causes.is_empty())
            .then(|| serde_json::to_vec(&chain.causes).ok())
            .flatten();
        let storage = self.app.state::<snapshots::Storage>();
        let appended = match storage.append_batch(session, at, export, changes, causes.as_deref()) {
            Ok(Some(batch)) => Appended::Stored(batch),
            Ok(None) => {
                tracing::warn!("the login snapshot was deleted; a new session starts");
                Appended::Gone
            }
            Err(err) => {
                if !chain.failed {
                    chain.failed = true;
                    tracing::error!(error = %err, "storing a batch failed");
                }
                Appended::Failed
            }
        };
        if appended != Appended::Failed {
            chain.causes.clear();
        }
        appended
    }

    /// Lists a batch in the panel.
    fn show(&mut self, at: i64, changes: Vec<Change>) {
        let batch = Batch { at, changes };
        let _ = self.app.emit(CHANGE_EVENT, &batch);
        self.batches
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .push(batch);
    }

    /// The login's record ends, and with it the live point.
    fn end_chain(&mut self) {
        self.chain = None;
        // The page still shows the head row as live.
        if self.app.state::<snapshots::Storage>().clear_live() {
            let _ = self.app.emit(SAVED_EVENT, ());
        }
    }

    fn tick(&mut self) {
        self.wishes.tick(&self.app);
        let now = Instant::now();
        if (cfg!(windows) || self.run.is_some()) && now >= self.next_scan {
            self.next_scan = now + GAME_SCAN;
            self.scan_game();
        }
        let game_running = self.game.is_some();
        if self.lost_to_missed_writes() {
            self.switch_to_narrow();
        }
        if self.raw_starved(now) {
            self.switch_to_etw();
        }
        let Some(run) = &mut self.run else {
            return;
        };
        match run.capture {
            Capture::Failed { retry_at } if now >= retry_at => self.restart_capture(),
            Capture::Running => {
                let last_frame = run.last_frame.load(Ordering::Relaxed);
                let fresh = last_frame >= run.frames_from_ms;
                if fresh && run.first_frame_ms.is_none() {
                    run.first_frame_ms = Some(last_frame);
                }
                if run.silence_restarted && fresh {
                    run.silence_restarted = false;
                }
                // Only once this game session sent frames: none come while
                // the game is closed.
                let silent = run.first_frame_ms.is_some()
                    && now_ms().saturating_sub(last_frame.max(run.frames_from_ms))
                        > SILENCE_LIMIT.as_millis() as u64;
                if game_running && silent && !run.silence_restarted {
                    tracing::warn!(
                        "no frames for a minute while the game runs; restarting capture"
                    );
                    run.silence_restarted = true;
                    self.restart_capture();
                }
            }
            Capture::Failed { .. } | Capture::Starting => {}
        }
    }

    fn scan_game(&mut self) {
        #[cfg(windows)]
        let found = {
            let processes =
                crate::win::capture::find_processes(&GAME_PROCESSES, &mut self.processes);
            crate::launcher::observe(&self.app, processes.as_deref());
            // Keep the last sync state on scan failure. The launcher sees both
            // clients, while auto sync still follows one session at a time.
            let Some(processes) = processes.filter(|_| self.run.is_some()) else {
                return;
            };
            sync_game(self.game, &processes)
        };
        #[cfg(target_os = "linux")]
        let found = crate::win::find_process(&GAME_PROCESSES, &mut self.processes).map(|p| {
            self.game.unwrap_or(Game {
                chinese: p.name == CHINESE_CLIENT,
                started_ms: p.started_ms,
            })
        });
        if self.game == found {
            return;
        }
        // A login of the client that goes on running goes on too.
        let goes_on =
            found.is_some_and(|game| login_is_of(game, self.status.login_at, self.chinese_client));
        if self.game.is_some() && !goes_on {
            // The game closed: keep what changed in this session. One started
            // again between two scans closed as well.
            self.save(true);
            // The next game starts at the title screen, not mid-login.
            self.raw_grace = RAW_GRACE;
            self.key = None;
            self.unreadable = false;
            self.connection_at = None;
            self.chinese_client = None;
            self.status.login_at = None;
            if let Some(run) = &mut self.run {
                run.frames_from_ms = now_ms();
                run.first_frame_ms = None;
            }
            if found.is_some() {
                self.clear_login();
            }
        }
        self.game = found;
        // Also for a game started long before sync: the client seeds its key
        // generator once per process, after this, and the key search starts here.
        if let Some(game) = found
            && let Some(input) = self.run.as_ref().and_then(|run| run.decoder.as_ref())
        {
            let _ = input.send(Input::GameStarted(game.started_ms));
        }
    }

    /// Works the status out and sends it on when it changed.
    fn publish(&mut self) {
        let status = self.derive();
        let before = self.status_shared();
        if status == before {
            return;
        }
        // The account stays out of the log: only what the panel's state is.
        if (status.phase, status.helper, &status.problem)
            != (before.phase, before.helper, &before.problem)
        {
            tracing::info!(
                phase = ?status.phase,
                helper = ?status.helper,
                problem = ?status.problem,
                entered = status.entered,
                "sync status"
            );
        }
        *self.shared.lock().unwrap_or_else(|e| e.into_inner()) = status.clone();
        crate::background::sync_status(&self.app, &status);
        let _ = self.app.emit(STATUS_EVENT, status);
    }

    /// The running game's server, by its version once it said, else by its
    /// process name.
    fn server(&self) -> Option<Server> {
        self.game
            .as_ref()
            .map(|game| match self.chinese_client.unwrap_or(game.chinese) {
                true => Server::China,
                false => Server::Global,
            })
    }

    fn status_shared(&self) -> Status {
        self.shared
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone()
    }

    fn derive(&mut self) -> Status {
        let now = Instant::now();
        let mut status = self.status.clone();
        status.compatible = self.compatible_now();
        status.server = self.server();
        let key = self.key.unwrap_or(KeyReport {
            state: KeyState::None,
            recovery_failed: false,
            login_uid: None,
        });
        let readable = key.state == KeyState::Session && !self.unreadable;
        status.entered = readable && self.game.is_some();

        let Some(run) = &self.run else {
            status.helper = if self.interrupted && status.problem == Some(Problem::HelperExited) {
                Helper::Exited
            } else {
                Helper::Off
            };
            status.phase = if self.starting {
                Phase::Starting
            } else if self.interrupted {
                Phase::Interrupted
            } else {
                Phase::Off
            };
            status.entered = false;
            status.server = if self.interrupted {
                self.lost_server
            } else {
                None
            };
            return status;
        };
        status.helper = match run.capture {
            Capture::Starting => Helper::Starting,
            Capture::Running => Helper::Running,
            Capture::Failed { .. } => Helper::Retrying,
        };
        let session_traffic = run.clocks.session_traffic.load(Ordering::Relaxed);
        let reading = now_ms().saturating_sub(session_traffic) <= READING_TTL;
        // Back at the title screen the session key is still held, but nothing
        // comes under it: the player is not in Teyvat (seen in the real test).
        status.entered &= reading;
        // Counted from the restart, not from the last frame before it.
        let silent_again = run.silence_restarted
            && now_ms().saturating_sub(
                run.last_frame
                    .load(Ordering::Relaxed)
                    .max(run.frames_from_ms),
            ) > 2 * SILENCE_LIMIT.as_millis() as u64;

        // Worked out anew below.
        if status.problem == Some(Problem::UseNpcap) {
            status.problem = None;
        }
        // What keeps a game from being read, worked out from the timings.
        if self.game.is_some() && !readable {
            let seen_login = self.connection_at.is_some();
            let in_game_already = !seen_login
                && run.first_frame_ms.is_some_and(|first| {
                    now_ms().saturating_sub(first) >= IN_WORLD_GRACE.as_millis() as u64
                });
            let key_lost = self.unreadable
                || key.recovery_failed
                || (key.state == KeyState::Dispatch
                    && now.saturating_duration_since(self.key_since) >= KEY_RECOVERY_GRACE);
            let no_key = key.state == KeyState::None
                && self
                    .connection_at
                    .is_some_and(|at| now.saturating_duration_since(at) >= NO_KEY_GRACE)
                && run.clocks.busiest_window.load(Ordering::Relaxed) >= LOGIN_BURST_FRAMES;
            let found = if key_lost {
                Some(Problem::KeyLost)
            } else if no_key {
                Some(Problem::PackOutdated)
            } else if in_game_already {
                Some(Problem::AlreadyInGame)
            } else {
                None
            };
            let found = run.raw.judge(found);
            if found == Some(Problem::UseNpcap)
                || found.is_some() && !matches!(status.problem, Some(Problem::SwitchedToCompatible))
            {
                status.problem = found;
            }
        } else if matches!(
            status.problem,
            Some(
                Problem::KeyLost
                    | Problem::PackOutdated
                    | Problem::AlreadyInGame
                    | Problem::SwitchedToCompatible
            )
        ) {
            status.problem = None;
        }
        self.status.problem.clone_from(&status.problem);
        // Not said yet of a move away from starved raw sockets: where pktmon
        // does not start, they come back, and logging in again is no help.
        if run.raw.starved
            && matches!(run.capture, Capture::Starting)
            && status.problem == Some(Problem::SwitchedToCompatible)
        {
            status.problem = self.status_shared().problem;
        }

        // Still retrying after a failure counts as lost too, or the phase
        // would flip back each time a retry starts.
        let lost = status.login_at.is_some()
            && ((run.failures > 0 && !matches!(run.capture, Capture::Running)) || silent_again);
        status.phase = if lost {
            status.lost_at = Some(session_traffic).filter(|&at| at != 0);
            Phase::Interrupted
        } else if self.game.is_none() {
            Phase::WaitingGame
        } else if status.entered && reading {
            Phase::Connected
        } else {
            Phase::WaitingLogin
        };
        if status.phase != Phase::Interrupted {
            status.lost_at = None;
        }
        status
    }
}

/// Whether the main window is the one the user is in.
#[cfg(windows)]
fn in_front(window: Option<isize>) -> bool {
    window.is_none_or(crate::win::capture::in_front)
}

/// polkit's prompt does not depend on it.
#[cfg(target_os = "linux")]
fn in_front(_window: Option<isize>) -> bool {
    true
}

/// Whether capturing with `method` takes administrator rights: all but Npcap
/// do, and Npcap when it was installed so.
pub fn needs_elevation(method: Method, npcap_admin_only: impl FnOnce() -> bool) -> bool {
    method != Method::Npcap || npcap_admin_only()
}

/// Whether a login with its key at `login_at` was lost to pktmon's missed
/// writes, the last at `missed_at` (unix ms): still unread `NARROW_AFTER`
/// after the key, with writes missed from `MISSED_BEFORE_LOGIN` before it on.
fn login_lost(login_at: Option<u64>, missed_at: Option<u64>, now: u64) -> bool {
    let (Some(login_at), Some(missed_at)) = (login_at, missed_at) else {
        return false;
    };
    now.saturating_sub(login_at) >= NARROW_AFTER
        && missed_at.saturating_add(MISSED_BEFORE_LOGIN) >= login_at
}

/// Parses one of auto sync's own exports, which always parse. Should one
/// not, the reason is not logged: it can quote a value.
/// The export with the records it lacks put in from `carry`, parsed once,
/// and its text.
fn parse(json: String, carry: &Carry) -> Option<(Export, String)> {
    let parsed = carry::parse_filled(json, carry)
        .and_then(|(value, json)| Some((account::from_value(value).ok()?, json)));
    if parsed.is_none() {
        tracing::error!("the export did not parse");
    }
    parsed
}

/// When an export was read: its own timestamp, which auto sync's all have.
fn taken_at(export: &Export) -> i64 {
    export
        .taken_at()
        .unwrap_or_else(|| i64::try_from(now_ms()).unwrap_or(i64::MAX))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(windows)]
    #[test]
    fn sync_follows_the_same_process_until_exit_then_hands_over() {
        use crate::win::capture::Running;
        let mut clients = [
            Running {
                pid: 1,
                name: CHINESE_CLIENT.into(),
                started_ms: Some(200),
            },
            Running {
                pid: 2,
                name: GAME_PROCESSES[1].into(),
                started_ms: Some(100),
            },
        ];
        let selected = sync_game(None, &clients);
        assert!(!selected.unwrap().chinese);
        clients.swap(0, 1);
        assert_eq!(sync_game(selected, &clients), selected);
        let other = sync_game(selected, &clients[1..]);
        assert!(other.unwrap().chinese);
        assert_eq!(sync_game(other, &clients), other);
        clients[1].started_ms = Some(300);
        assert_ne!(sync_game(other, &clients[1..]), other);
        assert_eq!(sync_game(other, &[]), None);
    }

    #[test]
    fn a_login_goes_on_only_with_the_client_it_was_read_from() {
        let game = Game {
            chinese: true,
            started_ms: Some(1_000),
            #[cfg(windows)]
            pid: 1,
        };
        assert!(login_is_of(game, Some(2_000), Some(true)));
        // The other client's, the closed run's of the same client, none read.
        assert!(!login_is_of(game, Some(2_000), Some(false)));
        assert!(!login_is_of(game, Some(500), Some(true)));
        assert!(!login_is_of(game, None, Some(true)));
        assert!(!login_is_of(game, Some(2_000), None));
    }

    #[test]
    fn only_npcap_open_to_everyone_captures_without_administrator_rights() {
        assert!(!needs_elevation(Method::Npcap, || false));
        assert!(needs_elevation(Method::Npcap, || true));
        for method in [Method::Auto, Method::Pktmon, Method::Compatible] {
            assert!(needs_elevation(method, || panic!("not asked")));
        }
    }

    #[test]
    fn few_frames_without_pktmon_suggest_npcap_and_not_a_new_login() {
        let start = Instant::now();
        let mut raw = RawSockets {
            without_pktmon: true,
            ..RawSockets::default()
        };
        let mut after = |seconds, frames| {
            let now = start + Duration::from_secs(seconds);
            raw.watch(true, frames, now, RAW_GRACE);
            raw.judge(Some(Problem::AlreadyInGame))
        };
        // Frames from before the game ran do not count.
        assert_eq!(after(0, 500), None);
        assert_eq!(after(179, 590), None);
        assert_eq!(after(180, 590), Some(Problem::UseNpcap));
        // A trickle never adds up to enough.
        assert_eq!(after(359, 680), Some(Problem::UseNpcap));
        assert_eq!(after(360, 680), Some(Problem::UseNpcap));
        // Enough came at once after all: the usual signs count again.
        assert_eq!(after(370, 780), Some(Problem::AlreadyInGame));
        assert_eq!(after(900, 780), Some(Problem::AlreadyInGame));
    }

    #[test]
    fn raw_sockets_that_bring_the_game_do_not_suggest_npcap() {
        let start = Instant::now();
        let mut raw = RawSockets {
            without_pktmon: true,
            ..RawSockets::default()
        };
        raw.watch(true, 0, start, RAW_GRACE);
        raw.watch(true, 110, start + Duration::from_secs(10), RAW_GRACE);
        raw.watch(true, 110, start + RAW_GRACE, RAW_GRACE);
        assert!(!raw.starved);
        assert_eq!(raw.judge(None), None);
    }

    #[test]
    fn with_pktmon_the_signs_stand_as_they_are() {
        let raw = RawSockets {
            starved: true,
            ..RawSockets::default()
        };
        assert_eq!(raw.judge(None), None);
        for problem in [
            Problem::AlreadyInGame,
            Problem::KeyLost,
            Problem::PackOutdated,
        ] {
            assert_eq!(raw.judge(Some(problem.clone())), Some(problem));
        }
    }

    #[test]
    fn the_wait_starts_over_when_the_game_closes() {
        let start = Instant::now();
        let mut raw = RawSockets::default();
        raw.watch(true, 0, start, RAW_GRACE);
        raw.watch(true, 0, start + RAW_GRACE, RAW_GRACE);
        assert!(raw.starved);
        raw.watch(false, 4, start + RAW_GRACE, RAW_GRACE);
        assert!(!raw.starved);
        raw.watch(true, 4, start + RAW_GRACE * 2, RAW_GRACE);
        assert!(!raw.starved);
    }

    #[test]
    fn a_login_the_frames_say_was_lost_is_still_said_before_the_wait_is_over() {
        let raw = RawSockets {
            without_pktmon: true,
            ..RawSockets::default()
        };
        for problem in [Problem::KeyLost, Problem::PackOutdated] {
            assert_eq!(raw.judge(Some(problem.clone())), Some(problem));
        }
    }

    #[test]
    fn no_frames_at_all_without_pktmon_suggest_npcap_too() {
        let start = Instant::now();
        let mut raw = RawSockets {
            without_pktmon: true,
            ..RawSockets::default()
        };
        raw.watch(true, 0, start, RAW_GRACE);
        assert_eq!(raw.judge(None), None);
        raw.watch(true, 0, start + RAW_GRACE, RAW_GRACE);
        assert_eq!(raw.judge(None), Some(Problem::UseNpcap));
    }

    #[test]
    fn a_login_is_lost_to_missed_writes_only_when_unread_after_them() {
        let login = 1_000_000;
        let later = login + NARROW_AFTER;
        // Writes missed during the login's burst, still unread 30 s on.
        assert!(login_lost(Some(login), Some(login + 300), later));
        // ...or just before its key.
        assert!(login_lost(Some(login), Some(login - 2_000), later));
        // Too soon to tell, or nothing missed.
        assert!(!login_lost(Some(login), Some(login + 300), later - 1));
        assert!(!login_lost(Some(login), None, later));
        // Writes missed long before this login belong to another.
        assert!(!login_lost(
            Some(login),
            Some(login - MISSED_BEFORE_LOGIN - 1),
            later
        ));
        // No login.
        assert!(!login_lost(None, Some(login), later));
    }
}
