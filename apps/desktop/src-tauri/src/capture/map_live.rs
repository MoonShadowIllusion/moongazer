// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Live map state for the in-app Teyvat map overlay. The overlay is a copy of
//! genshin-sniffer's userscript; this module gives it the same packet bodies
//! from the traffic Moongazer already decodes.
//!
//! The state survives between readers: opening the map late still gets every
//! entity that is currently in the scene.

use std::collections::{BTreeMap, VecDeque};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard};
use std::time::{SystemTime, UNIX_EPOCH};

use prost::Message as _;
use serde_json::{Value, json};
use teyvatme_protocol::GameCommand;

const APPEAR: u16 = 0x5c60;
const MOTION: u16 = 0x128a;
const SERVER_MOTION: u16 = 0x1111;
const DISAPPEAR: u16 = 0x5229;
const QUERY_PATH: u16 = 0x0935;
const TELEPORT_REQUEST: u16 = 0x0f13;
const TELEPORT_RESPONSE: u16 = 0x5cd9;
const PLAYER_BRIEFS: u16 = 0x09f4;
const PLAYER_PROFILES: u16 = 0x6196;
const PLAYER_JOINED: u16 = 0x125a;

const HISTORY: usize = 192;

static LIVE: LazyLock<MapLive> = LazyLock::new(MapLive::default);

pub(crate) fn live() -> &'static MapLive {
    &LIVE
}

#[derive(Default)]
pub(crate) struct MapLive {
    inner: Mutex<Inner>,
}

#[derive(Default)]
struct Inner {
    epoch: u64,
    seq: u64,
    uid: Option<u32>,
    active: bool,
    scene: Option<u32>,
    entities: BTreeMap<u32, SceneEntityInfo>,
    names: BTreeMap<u32, String>,
    history: VecDeque<Published>,
}

struct Published {
    seq: u64,
    text: Arc<str>,
}

impl MapLive {
    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    /// Sets the account's UID, which the overlay uses to tell the local
    /// avatar from other players' avatars. A change republishes the snapshot
    /// so a page that already has the scene re-identifies the local avatar.
    pub(crate) fn set_uid(&self, uid: Option<u32>, at_ms: u64) {
        let uid = uid.filter(|id| *id != 0);
        let mut state = self.lock();
        if state.uid == uid {
            return;
        }
        state.uid = uid;
        state.publish_snapshot(at_ms);
    }

    /// Whether auto sync is currently capturing. The overlay uses this to
    /// distinguish "off" from a running capture that has not seen the game
    /// world yet.
    pub(crate) fn set_active(&self, active: bool) {
        let mut state = self.lock();
        if state.active == active {
            return;
        }
        state.active = active;
        state.seq = state.seq.saturating_add(1);
        let text = json!({
            "kind": "status",
            "epoch": state.epoch,
            "cursor": state.seq,
            "active": active,
        })
        .to_string();
        state.remember(text);
    }

    /// A new game session (or login) discards the old scene. Its epoch makes
    /// a page with an older snapshot ignore packets from this one.
    pub(crate) fn reset(&self) {
        let mut state = self.lock();
        state.epoch = state.epoch.wrapping_add(1);
        state.scene = None;
        state.entities.clear();
        state.names.clear();
        state.history.clear();
        state.publish_snapshot(now_ms());
    }

    pub(crate) fn on_commands(&self, commands: &[GameCommand], at_ms: u64) {
        let mut state = self.lock();
        for command in commands {
            state.command(command, at_ms);
        }
    }

    /// The complete state to start or resume a page with. Its cursor is the
    /// point after which deltas are delivered.
    pub(crate) fn snapshot(&self) -> (u64, String) {
        let state = self.lock();
        let text = state.snapshot_text(state.seq, now_ms());
        (state.seq, text)
    }

    /// Packets published after `cursor`. `None` means the reader fell behind
    /// the retained history and needs a fresh snapshot instead.
    pub(crate) fn messages_after(&self, cursor: u64) -> Option<Vec<String>> {
        let state = self.lock();
        if state.seq == cursor {
            return Some(Vec::new());
        }
        let first = state.history.front()?.seq;
        if state.seq < cursor || first > cursor.saturating_add(1) {
            return None;
        }
        Some(
            state
                .history
                .iter()
                .filter(|message| message.seq > cursor)
                .map(|message| message.text.to_string())
                .collect(),
        )
    }
}

impl Inner {
    fn command(&mut self, command: &GameCommand, at_ms: u64) {
        let bytes = command.proto_data.as_slice();
        match command.command_id {
            PLAYER_BRIEFS => {
                let Ok(notify) = PlayerBriefList::decode(bytes) else {
                    return;
                };
                self.remember_names(
                    notify
                        .players
                        .into_iter()
                        .map(|player| (player.uid, player.nickname)),
                    at_ms,
                );
            }
            PLAYER_PROFILES => {
                let Ok(notify) = PlayerProfileList::decode(bytes) else {
                    return;
                };
                self.remember_names(
                    notify.players.into_iter().filter_map(|player| {
                        let brief = player.brief?;
                        Some((brief.uid, brief.nickname))
                    }),
                    at_ms,
                );
            }
            PLAYER_JOINED => {
                let Ok(notify) = PlayerJoinedNotify::decode(bytes) else {
                    return;
                };
                self.remember_names([(notify.uid, notify.nickname)], at_ms);
            }
            APPEAR => {
                let Ok(notify) = SceneEntityAppearNotify::decode(bytes) else {
                    return;
                };
                let mut entities = Vec::new();
                for mut entity in notify.entity_list {
                    if entity.entity_id == 0 {
                        continue;
                    }
                    if entity.name.is_empty()
                        && let Some(avatar) = entity.avatar.as_ref()
                        && let Some(name) = self.names.get(&avatar.uid)
                    {
                        entity.name.clone_from(name);
                    }
                    self.entities.insert(entity.entity_id, entity.clone());
                    entities.push(entity);
                }
                if !entities.is_empty() {
                    let body = json!({
                        "entity_list": entities,
                        "appear_type": notify.appear_type,
                        "param": notify.param,
                    });
                    self.publish_packet(APPEAR, body, at_ms);
                }
            }
            MOTION => {
                let Ok(notify) = EntityMotionSyncNotify::decode(bytes) else {
                    return;
                };
                let mut groups = Vec::new();
                for group in notify.group_list {
                    let Some((entity_id, motion)) = group_motion(&group) else {
                        continue;
                    };
                    // The overlay identifies the player by the last avatar ID it saw, even
                    // after that entity disappears. Forward motion for every entity so the
                    // player arrow keeps updating instead of waiting for a new appear packet.
                    if let Some(entity) = self.entities.get_mut(&entity_id) {
                        merge_motion(entity, motion);
                    }
                    groups.push(group);
                }
                if !groups.is_empty() {
                    self.publish_packet(MOTION, json!({ "group_list": groups }), at_ms);
                }
            }
            SERVER_MOTION => {
                let Ok(notify) = ServerMotionNotify::decode(bytes) else {
                    return;
                };
                let mut motions = Vec::new();
                for motion in notify.motions {
                    let Some((entity_id, motion_info)) = motion
                        .motion
                        .as_ref()
                        .and_then(|m| m.motion_info.clone().map(|info| (m.entity_id, info)))
                    else {
                        continue;
                    };
                    if entity_id == 0 {
                        continue;
                    }
                    if let Some(entity) = self.entities.get_mut(&entity_id) {
                        merge_motion(entity, motion_info);
                    }
                    motions.push(motion);
                }
                if !motions.is_empty() {
                    self.publish_packet(SERVER_MOTION, json!({ "motions": motions }), at_ms);
                }
            }
            DISAPPEAR => {
                let Ok(notify) = SceneEntityDisappearNotify::decode(bytes) else {
                    return;
                };
                let mut removed = Vec::new();
                for entity_id in notify.entity_id_list {
                    if self.entities.remove(&entity_id).is_some() {
                        removed.push(entity_id);
                    }
                }
                if !removed.is_empty() {
                    let body = json!({
                        "disappear_type": notify.disappear_type,
                        "entity_id_list": removed,
                    });
                    self.publish_packet(DISAPPEAR, body, at_ms);
                }
            }
            QUERY_PATH => {
                if let Ok(request) = QueryPathReq::decode(bytes) {
                    self.enter_scene(Some(request.scene_id), at_ms, false);
                }
            }
            TELEPORT_REQUEST => {
                if let Ok(request) = SceneTransToPointReq::decode(bytes) {
                    // The overlay clears its entities for every teleport, also
                    // when it stays in the same scene (60-live-state.js). Keep
                    // the next snapshot consistent with what the overlay shows.
                    self.enter_scene(Some(request.scene_id), at_ms, true);
                }
            }
            TELEPORT_RESPONSE => {
                if let Ok(response) = SceneTransToPointRsp::decode(bytes) {
                    self.enter_scene(Some(response.scene_id), at_ms, false);
                }
            }
            _ => {}
        }
    }

    /// Player entities arrive with an empty name; their nickname comes from
    /// the multiplayer profile notifications instead. Add names to entities
    /// already on the map when a profile arrives after their appearance.
    fn remember_names(&mut self, players: impl IntoIterator<Item = (u32, String)>, at_ms: u64) {
        let mut renamed = BTreeMap::new();
        for (uid, nickname) in players {
            if uid == 0 || nickname.is_empty() {
                continue;
            }
            self.names.insert(uid, nickname.clone());
            for (id, entity) in &mut self.entities {
                let is_avatar = entity
                    .avatar
                    .as_ref()
                    .is_some_and(|avatar| avatar.uid == uid);
                if is_avatar && entity.name.is_empty() {
                    entity.name.clone_from(&nickname);
                    // The local player is drawn as an arrow; replaying its appear would also
                    // roll back the position received from motion updates.
                    if self.uid != Some(uid) {
                        renamed.insert(*id, entity.clone());
                    }
                }
            }
        }
        if !renamed.is_empty() {
            let entity_list: Vec<_> = renamed.into_values().collect();
            let body = json!({
                "entity_list": entity_list,
                "appear_type": 0,
                "param": 0,
            });
            self.publish_packet(APPEAR, body, at_ms);
        }
    }

    /// Apply a scene update. Learning the first scene after a login keeps the
    /// entities already announced for it: the overlay only clears on a later
    /// scene change or on a teleport (adoptScene in 60-live-state.js). A
    /// teleport request clears even when its scene is unknown or unchanged.
    fn enter_scene(&mut self, scene: Option<u32>, at_ms: u64, teleport: bool) {
        let scene = scene.filter(|id| *id != 0);
        if teleport {
            if scene.is_some() {
                self.scene = scene;
            }
            self.entities.clear();
            self.publish_snapshot(at_ms);
            return;
        }
        let Some(scene) = scene else {
            return;
        };
        let previous = self.scene;
        if previous == Some(scene) {
            return;
        }
        self.scene = Some(scene);
        if previous.is_some() {
            self.entities.clear();
        }
        self.publish_snapshot(at_ms);
    }

    fn publish_packet(&mut self, command: u16, body: Value, at_ms: u64) {
        self.seq = self.seq.saturating_add(1);
        let text = json!({
            "kind": "packets",
            "epoch": self.epoch,
            "cursor": self.seq,
            "packets": [{
                "cmd": format!("0x{command:04x}"),
                "ts": at_ms,
                "body": body,
            }],
        })
        .to_string();
        self.remember(text);
    }

    fn publish_snapshot(&mut self, at_ms: u64) {
        self.seq = self.seq.saturating_add(1);
        let text = self.snapshot_text(self.seq, at_ms);
        self.remember(text);
    }

    fn remember(&mut self, text: String) {
        self.history.push_back(Published {
            seq: self.seq,
            text: Arc::from(text),
        });
        while self.history.len() > HISTORY {
            self.history.pop_front();
        }
    }

    fn snapshot_text(&self, cursor: u64, at_ms: u64) -> String {
        let mut packets = Vec::new();
        if let Some(scene) = self.scene {
            packets.push(json!({
                "cmd": "0x0935",
                "ts": at_ms,
                "body": { "scene_id": scene },
            }));
        }
        if !self.entities.is_empty() {
            let entities: Vec<_> = self.entities.values().collect();
            packets.push(json!({
                "cmd": "0x5c60",
                "ts": at_ms,
                "body": { "entity_list": entities },
            }));
        }
        json!({
            "kind": "snapshot",
            "epoch": self.epoch,
            "cursor": cursor,
            "active": self.active,
            "player": {
                "uid": self.uid.map(|id| id.to_string()).unwrap_or_default(),
            },
            "packets": packets,
        })
        .to_string()
    }
}

fn group_motion(group: &EntityMotionGroup) -> Option<(u32, MotionInfo)> {
    let motion = group.payload.as_ref()?.r#move.as_ref()?.motion.as_ref()?;
    Some((motion.entity_id, motion.motion_info.clone()?))
}

/// Merges a motion update into an entity's stored motion without dropping
/// position or rotation that a partial update leaves out.
fn merge_motion(entity: &mut SceneEntityInfo, incoming: MotionInfo) {
    let Some(current) = entity.motion_info.as_mut() else {
        entity.motion_info = Some(incoming);
        return;
    };
    if incoming.pos.is_some() {
        current.pos = incoming.pos;
    }
    if incoming.rot.is_some() {
        current.rot = incoming.rot;
    }
    if incoming.speed.is_some() {
        current.speed = incoming.speed;
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| {
            u64::try_from(elapsed.as_millis()).unwrap_or(u64::MAX)
        })
}

/// The part of the game's scene messages that the overlay reads. Field names
/// and numbers follow the upstream userscript's protocol; unknown fields are
/// ignored by prost.
mod proto {
    use serde::Serialize;

    #[derive(Clone, PartialEq, Serialize, prost::Message)]
    pub(super) struct Vector {
        #[prost(float, tag = "1")]
        pub(super) x: f32,
        #[prost(float, tag = "2")]
        pub(super) y: f32,
        #[prost(float, tag = "3")]
        pub(super) z: f32,
    }

    #[derive(Clone, PartialEq, Serialize, prost::Message)]
    pub(super) struct MotionInfo {
        #[prost(message, optional, tag = "1")]
        pub(super) pos: Option<Vector>,
        #[prost(message, optional, tag = "2")]
        pub(super) rot: Option<Vector>,
        #[prost(message, optional, tag = "3")]
        pub(super) speed: Option<Vector>,
    }

    #[derive(Clone, PartialEq, Serialize, prost::Message)]
    pub(super) struct SceneAvatarInfo {
        #[prost(uint32, tag = "1")]
        pub(super) uid: u32,
        #[prost(uint32, tag = "2")]
        pub(super) avatar_id: u32,
        #[prost(uint64, tag = "3")]
        pub(super) guid: u64,
        #[prost(uint32, tag = "4")]
        pub(super) peer_id: u32,
    }

    #[derive(Clone, PartialEq, Serialize, prost::Message)]
    pub(super) struct SceneMonsterInfo {
        #[prost(uint32, tag = "1")]
        pub(super) monster_id: u32,
        #[prost(uint32, tag = "2")]
        pub(super) group_id: u32,
        #[prost(uint32, tag = "3")]
        pub(super) config_id: u32,
    }

    #[derive(Clone, PartialEq, Serialize, prost::Message)]
    pub(super) struct SceneNpcInfo {
        #[prost(uint32, tag = "1")]
        pub(super) npc_id: u32,
        #[prost(uint32, tag = "2")]
        pub(super) room_id: u32,
        #[prost(uint32, tag = "3")]
        pub(super) parent_quest_id: u32,
        #[prost(uint32, tag = "4")]
        pub(super) block_id: u32,
        #[prost(uint32, tag = "5")]
        pub(super) group_id: u32,
        #[prost(uint32, tag = "6")]
        pub(super) config_id: u32,
    }

    #[derive(Clone, PartialEq, Serialize, prost::Message)]
    pub(super) struct SceneGadgetInfo {
        #[prost(uint32, tag = "1")]
        pub(super) gadget_id: u32,
        #[prost(uint32, tag = "2")]
        pub(super) group_id: u32,
        #[prost(uint32, tag = "3")]
        pub(super) config_id: u32,
        #[prost(uint32, tag = "4")]
        pub(super) owner_entity_id: u32,
        #[prost(uint32, tag = "5")]
        pub(super) gadget_state: u32,
        #[prost(uint32, tag = "6")]
        pub(super) gadget_type: u32,
        #[prost(bool, tag = "7")]
        pub(super) is_show_cutscene: bool,
        #[prost(uint32, tag = "8")]
        pub(super) authority_peer_id: u32,
        #[prost(bool, tag = "9")]
        pub(super) is_enable_interact: bool,
        #[prost(uint32, tag = "10")]
        pub(super) interact_id: u32,
    }

    #[derive(Clone, PartialEq, Serialize, prost::Message)]
    pub(super) struct SceneEntityInfo {
        #[prost(int32, tag = "1")]
        pub(super) entity_type: i32,
        #[prost(uint32, tag = "2")]
        pub(super) entity_id: u32,
        #[prost(string, tag = "3")]
        pub(super) name: String,
        #[prost(message, optional, tag = "4")]
        pub(super) motion_info: Option<MotionInfo>,
        #[prost(uint32, tag = "7")]
        pub(super) life_state: u32,
        #[prost(message, optional, tag = "10")]
        pub(super) avatar: Option<SceneAvatarInfo>,
        #[prost(message, optional, tag = "11")]
        pub(super) monster: Option<SceneMonsterInfo>,
        #[prost(message, optional, tag = "12")]
        pub(super) npc: Option<SceneNpcInfo>,
        #[prost(message, optional, tag = "13")]
        pub(super) gadget: Option<SceneGadgetInfo>,
        #[prost(message, optional, tag = "21")]
        pub(super) authority_info: Option<EntityAuthorityInfo>,
        #[prost(message, optional, tag = "25")]
        pub(super) fixed_position: Option<FixedPositionInfo>,
    }

    /// Some static entities have no usable motion position. The overlay falls
    /// back to these messages, so keep the two vectors it reads.
    #[derive(Clone, PartialEq, Serialize, prost::Message)]
    pub(super) struct EntityAuthorityInfo {
        #[prost(message, optional, tag = "4")]
        pub(super) pos: Option<Vector>,
        #[prost(message, optional, tag = "8")]
        pub(super) rot: Option<Vector>,
    }

    #[derive(Clone, PartialEq, Serialize, prost::Message)]
    pub(super) struct FixedPositionInfo {
        #[prost(message, optional, tag = "2")]
        pub(super) pos: Option<VectorInt64>,
        #[prost(message, optional, tag = "3")]
        pub(super) rot: Option<VectorInt64>,
    }

    #[derive(Clone, PartialEq, Serialize, prost::Message)]
    pub(super) struct VectorInt64 {
        #[prost(int64, tag = "1")]
        pub(super) x: i64,
        #[prost(int64, tag = "2")]
        pub(super) y: i64,
        #[prost(int64, tag = "3")]
        pub(super) z: i64,
    }

    #[derive(Clone, PartialEq, prost::Message)]
    pub(super) struct PlayerBriefList {
        #[prost(message, repeated, tag = "4")]
        pub(super) players: Vec<PlayerBrief>,
    }

    #[derive(Clone, PartialEq, prost::Message)]
    pub(super) struct PlayerBrief {
        #[prost(uint32, tag = "1")]
        pub(super) uid: u32,
        #[prost(string, tag = "2")]
        pub(super) nickname: String,
    }

    #[derive(Clone, PartialEq, prost::Message)]
    pub(super) struct PlayerProfileList {
        #[prost(message, repeated, tag = "4")]
        pub(super) players: Vec<PlayerProfile>,
    }

    #[derive(Clone, PartialEq, prost::Message)]
    pub(super) struct PlayerProfile {
        #[prost(message, optional, tag = "2")]
        pub(super) brief: Option<PlayerBrief>,
    }

    #[derive(Clone, PartialEq, prost::Message)]
    pub(super) struct PlayerJoinedNotify {
        #[prost(uint32, tag = "1")]
        pub(super) uid: u32,
        #[prost(string, tag = "11")]
        pub(super) nickname: String,
    }

    #[derive(Clone, PartialEq, prost::Message)]
    pub(super) struct SceneEntityAppearNotify {
        #[prost(message, repeated, tag = "7")]
        pub(super) entity_list: Vec<SceneEntityInfo>,
        #[prost(int32, tag = "11")]
        pub(super) appear_type: i32,
        #[prost(uint32, tag = "14")]
        pub(super) param: u32,
    }

    #[derive(Clone, PartialEq, prost::Message)]
    pub(super) struct SceneEntityDisappearNotify {
        #[prost(int32, tag = "5")]
        pub(super) disappear_type: i32,
        #[prost(uint32, repeated, tag = "11")]
        pub(super) entity_id_list: Vec<u32>,
    }

    #[derive(Clone, PartialEq, prost::Message)]
    pub(super) struct EntityMotionSyncNotify {
        #[prost(message, repeated, tag = "10")]
        pub(super) group_list: Vec<EntityMotionGroup>,
    }

    /// Motion pushed by the server for other players and nearby entities.
    /// Its field 11 repeats the same wrapper used inside an
    /// `EntityMotionGroup`.
    #[derive(Clone, PartialEq, prost::Message)]
    pub(super) struct ServerMotionNotify {
        #[prost(message, repeated, tag = "11")]
        pub(super) motions: Vec<EntityMotionWrapper>,
    }

    #[derive(Clone, PartialEq, Serialize, prost::Message)]
    pub(super) struct EntityMotionGroup {
        #[prost(message, optional, tag = "1")]
        pub(super) payload: Option<EntityMotionPayload>,
        #[prost(uint32, tag = "10")]
        pub(super) flags: u32,
    }

    #[derive(Clone, PartialEq, Serialize, prost::Message)]
    pub(super) struct EntityMotionPayload {
        #[prost(message, optional, tag = "11")]
        #[serde(rename = "move")]
        pub(super) r#move: Option<EntityMotionWrapper>,
    }

    #[derive(Clone, PartialEq, Serialize, prost::Message)]
    pub(super) struct EntityMotionWrapper {
        #[prost(message, optional, tag = "4")]
        pub(super) motion: Option<EntityMotion>,
        #[prost(uint32, tag = "5")]
        pub(super) motion_category: u32,
        #[prost(uint32, tag = "14")]
        pub(super) motion_param: u32,
    }

    #[derive(Clone, PartialEq, Serialize, prost::Message)]
    pub(super) struct EntityMotion {
        #[prost(uint32, tag = "1")]
        pub(super) entity_id: u32,
        #[prost(message, optional, tag = "2")]
        pub(super) motion_info: Option<MotionInfo>,
    }

    #[derive(Clone, PartialEq, prost::Message)]
    pub(super) struct QueryPathReq {
        #[prost(uint32, tag = "4")]
        pub(super) scene_id: u32,
    }

    #[derive(Clone, PartialEq, prost::Message)]
    pub(super) struct SceneTransToPointReq {
        #[prost(uint32, tag = "7")]
        pub(super) point_id: u32,
        #[prost(uint32, tag = "10")]
        pub(super) scene_id: u32,
    }

    #[derive(Clone, PartialEq, prost::Message)]
    pub(super) struct SceneTransToPointRsp {
        #[prost(uint32, tag = "7")]
        pub(super) scene_id: u32,
        #[prost(uint32, tag = "15")]
        pub(super) point_id: u32,
    }
}

use proto::*;

#[cfg(test)]
mod tests {
    use super::*;

    fn command(id: u16, message: &impl prost::Message) -> GameCommand {
        let data = message.encode_to_vec();
        GameCommand {
            command_id: id,
            header_len: 0,
            data_len: data.len() as u32,
            proto_header: Vec::new(),
            proto_data: data,
            sent: false,
        }
    }

    fn entity(id: u32, kind: i32, name: &str) -> SceneEntityInfo {
        SceneEntityInfo {
            entity_type: kind,
            entity_id: id,
            name: name.into(),
            motion_info: Some(MotionInfo {
                pos: Some(Vector {
                    x: 1.0,
                    y: 2.0,
                    z: 3.0,
                }),
                rot: Some(Vector {
                    x: 0.0,
                    y: 90.0,
                    z: 0.0,
                }),
                speed: None,
            }),
            life_state: 1,
            avatar: None,
            monster: Some(SceneMonsterInfo {
                monster_id: 900000101,
                group_id: 1,
                config_id: 7,
            }),
            npc: None,
            gadget: None,
            authority_info: None,
            fixed_position: None,
        }
    }

    fn avatar_entity(id: u32, uid: u32) -> SceneEntityInfo {
        let mut value = entity(id, 1, "");
        value.monster = None;
        value.avatar = Some(SceneAvatarInfo {
            uid,
            avatar_id: 10000001,
            guid: 1,
            peer_id: 0,
        });
        value
    }

    fn motion(entity_id: u32) -> EntityMotionGroup {
        EntityMotionGroup {
            payload: Some(EntityMotionPayload {
                r#move: Some(motion_wrapper(entity_id)),
            }),
            flags: 0,
        }
    }

    fn motion_wrapper(entity_id: u32) -> EntityMotionWrapper {
        EntityMotionWrapper {
            motion: Some(EntityMotion {
                entity_id,
                motion_info: Some(MotionInfo {
                    pos: Some(Vector {
                        x: 4.0,
                        y: 5.0,
                        z: 6.0,
                    }),
                    rot: None,
                    speed: None,
                }),
            }),
            motion_category: 0,
            motion_param: 0,
        }
    }

    struct Fixture(MapLive);

    impl Fixture {
        fn new() -> Self {
            let fixture = Self(MapLive::default());
            fixture.0.lock().uid = Some(800000001);
            fixture
        }

        fn send(&self, id: u16, message: &impl prost::Message, at_ms: u64) {
            self.0.on_commands(&[command(id, message)], at_ms);
        }

        fn enter(&self, scene: u32, at_ms: u64) {
            self.send(QUERY_PATH, &QueryPathReq { scene_id: scene }, at_ms);
        }

        fn appear(&self, entities: Vec<SceneEntityInfo>, at_ms: u64) {
            self.send(
                APPEAR,
                &SceneEntityAppearNotify {
                    entity_list: entities,
                    appear_type: 1,
                    param: 0,
                },
                at_ms,
            );
        }

        fn snapshot(&self) -> Value {
            let (_, text) = self.0.snapshot();
            serde_json::from_str(&text).expect("snapshot is JSON")
        }

        fn deltas(&self, cursor: u64) -> Vec<Value> {
            self.0
                .messages_after(cursor)
                .expect("history retained")
                .into_iter()
                .map(|text| serde_json::from_str(&text).expect("delta is JSON"))
                .collect()
        }
    }

    #[test]
    fn a_late_reader_gets_the_scene_and_entities_already_seen() {
        let fixture = Fixture::new();
        fixture.enter(3, 100);
        fixture.appear(vec![entity(42, 2, "Synthetic Entity")], 200);

        let snapshot = fixture.snapshot();
        assert_eq!(snapshot["kind"], "snapshot");
        assert_eq!(snapshot["epoch"], 0);
        assert_eq!(snapshot["cursor"], 2);
        assert_eq!(snapshot["active"], false);
        assert_eq!(snapshot["player"]["uid"], "800000001");
        assert_eq!(snapshot["packets"].as_array().map(Vec::len), Some(2));
        assert_eq!(snapshot["packets"][0]["cmd"], "0x0935");
        assert_eq!(snapshot["packets"][0]["body"]["scene_id"], 3);
        assert_eq!(snapshot["packets"][1]["cmd"], "0x5c60");
        let list = &snapshot["packets"][1]["body"]["entity_list"];
        assert_eq!(list[0]["entity_id"], 42);
        assert_eq!(list[0]["entity_type"], 2);
        assert_eq!(list[0]["monster"]["monster_id"], 900000101);
        assert_eq!(list[0]["motion_info"]["pos"]["z"], 3.0);

        let delta = fixture.deltas(1);
        assert_eq!(delta.len(), 1);
        assert_eq!(delta[0]["kind"], "packets");
        assert_eq!(delta[0]["cursor"], 2);
        assert_eq!(delta[0]["packets"][0]["cmd"], "0x5c60");
        assert_eq!(delta[0]["packets"][0]["ts"], 200);
    }

    #[test]
    fn avatars_get_nicknames_from_multiplayer_profile_packets() {
        let fixture = Fixture::new();
        fixture.enter(3, 100);
        fixture.send(
            PLAYER_JOINED,
            &PlayerJoinedNotify {
                uid: 800000012,
                nickname: "Synthetic Joined".into(),
            },
            110,
        );
        fixture.send(
            PLAYER_PROFILES,
            &PlayerProfileList {
                players: vec![PlayerProfile {
                    brief: Some(PlayerBrief {
                        uid: 800000013,
                        nickname: "Synthetic Wrapped".into(),
                    }),
                }],
            },
            120,
        );
        fixture.send(
            PLAYER_BRIEFS,
            &PlayerBriefList {
                players: vec![
                    PlayerBrief {
                        uid: 800000001,
                        nickname: "Synthetic Self".into(),
                    },
                    PlayerBrief {
                        uid: 800000014,
                        nickname: "Synthetic Brief".into(),
                    },
                ],
            },
            130,
        );
        fixture.appear(
            vec![
                avatar_entity(42, 800000012),
                avatar_entity(43, 800000013),
                avatar_entity(44, 800000014),
                avatar_entity(41, 800000001),
            ],
            200,
        );

        let snapshot = fixture.snapshot();
        let entities = &snapshot["packets"][1]["body"]["entity_list"];
        assert_eq!(entities[0]["name"], "Synthetic Self");
        assert_eq!(entities[1]["name"], "Synthetic Joined");
        assert_eq!(entities[2]["name"], "Synthetic Wrapped");
        assert_eq!(entities[3]["name"], "Synthetic Brief");
    }

    #[test]
    fn a_late_profile_renames_a_teammate_without_replaying_the_local_avatar() {
        let fixture = Fixture::new();
        fixture.enter(3, 100);
        fixture.appear(
            vec![avatar_entity(41, 800000001), avatar_entity(42, 800000012)],
            200,
        );
        fixture.send(
            PLAYER_BRIEFS,
            &PlayerBriefList {
                players: vec![PlayerBrief {
                    uid: 800000001,
                    nickname: "Synthetic Self".into(),
                }],
            },
            300,
        );
        assert!(fixture.deltas(2).is_empty());
        let snapshot = fixture.snapshot();
        assert_eq!(
            snapshot["packets"][1]["body"]["entity_list"][0]["name"],
            "Synthetic Self"
        );

        fixture.send(
            PLAYER_JOINED,
            &PlayerJoinedNotify {
                uid: 800000012,
                nickname: "Synthetic Joined".into(),
            },
            400,
        );
        let deltas = fixture.deltas(2);
        assert_eq!(deltas.len(), 1);
        assert_eq!(deltas[0]["packets"][0]["cmd"], "0x5c60");
        let renamed = &deltas[0]["packets"][0]["body"]["entity_list"];
        assert_eq!(renamed.as_array().map(Vec::len), Some(1));
        assert_eq!(renamed[0]["entity_id"], 42);
        assert_eq!(renamed[0]["name"], "Synthetic Joined");
        let snapshot = fixture.snapshot();
        assert_eq!(
            snapshot["packets"][1]["body"]["entity_list"][1]["name"],
            "Synthetic Joined"
        );
    }

    #[test]
    fn resetting_the_session_discards_cached_nicknames() {
        let fixture = Fixture::new();
        fixture.send(
            PLAYER_JOINED,
            &PlayerJoinedNotify {
                uid: 800000012,
                nickname: "Synthetic Joined".into(),
            },
            100,
        );
        fixture.0.reset();
        fixture.enter(3, 200);
        fixture.appear(vec![avatar_entity(42, 800000012)], 300);

        let snapshot = fixture.snapshot();
        assert_eq!(snapshot["packets"][1]["body"]["entity_list"][0]["name"], "");
    }

    #[test]
    fn motion_updates_known_entities_and_forwards_unknown_ones() {
        let fixture = Fixture::new();
        fixture.enter(3, 100);
        fixture.appear(
            vec![
                entity(42, 2, "Synthetic Entity"),
                entity(43, 2, "Other Entity"),
            ],
            200,
        );
        fixture.send(
            MOTION,
            &EntityMotionSyncNotify {
                group_list: vec![motion(42), motion(999)],
            },
            300,
        );

        let snapshot = fixture.snapshot();
        let entities = &snapshot["packets"][1]["body"]["entity_list"];
        assert_eq!(entities[0]["motion_info"]["pos"]["x"], 4.0);
        assert_eq!(entities[1]["motion_info"]["pos"]["x"], 1.0);
        let deltas = fixture.deltas(2);
        assert_eq!(deltas.len(), 1);
        let groups = &deltas[0]["packets"][0]["body"]["group_list"];
        assert_eq!(groups.as_array().map(Vec::len), Some(2));
        assert_eq!(groups[0]["payload"]["move"]["motion"]["entity_id"], 42);
        assert_eq!(groups[1]["payload"]["move"]["motion"]["entity_id"], 999);
    }

    #[test]
    fn server_motion_updates_entities_and_is_forwarded() {
        let fixture = Fixture::new();
        fixture.enter(3, 100);
        fixture.appear(vec![entity(42, 1, "Synthetic Avatar")], 200);
        fixture.send(
            SERVER_MOTION,
            &ServerMotionNotify {
                motions: vec![motion_wrapper(42), motion_wrapper(999)],
            },
            300,
        );

        let snapshot = fixture.snapshot();
        let entities = &snapshot["packets"][1]["body"]["entity_list"];
        assert_eq!(entities[0]["motion_info"]["pos"]["x"], 4.0);
        let deltas = fixture.deltas(2);
        assert_eq!(deltas.len(), 1);
        assert_eq!(deltas[0]["packets"][0]["cmd"], "0x1111");
        let motions = &deltas[0]["packets"][0]["body"]["motions"];
        assert_eq!(motions.as_array().map(Vec::len), Some(2));
        assert_eq!(motions[0]["motion"]["entity_id"], 42);
        assert_eq!(motions[0]["motion"]["motion_info"]["pos"]["x"], 4.0);
        assert_eq!(motions[1]["motion"]["entity_id"], 999);
    }

    #[test]
    fn motion_is_forwarded_after_its_entity_disappears() {
        let fixture = Fixture::new();
        fixture.enter(3, 100);
        fixture.appear(vec![entity(42, 1, "Synthetic Avatar")], 200);
        fixture.send(
            DISAPPEAR,
            &SceneEntityDisappearNotify {
                disappear_type: 1,
                entity_id_list: vec![42],
            },
            300,
        );
        fixture.send(
            MOTION,
            &EntityMotionSyncNotify {
                group_list: vec![motion(42)],
            },
            400,
        );

        let delta = fixture.deltas(3);
        assert_eq!(delta.len(), 1);
        assert_eq!(delta[0]["kind"], "packets");
        assert_eq!(delta[0]["packets"][0]["cmd"], "0x128a");
        let motion = &delta[0]["packets"][0]["body"]["group_list"][0]["payload"]["move"]["motion"];
        assert_eq!(motion["entity_id"], 42);
        assert_eq!(motion["motion_info"]["pos"]["x"], 4.0);
    }

    #[test]
    fn disappearance_removes_only_the_listed_entities() {
        let fixture = Fixture::new();
        fixture.enter(3, 100);
        fixture.appear(
            vec![
                entity(42, 2, "Synthetic Entity"),
                entity(43, 2, "Other Entity"),
            ],
            200,
        );
        fixture.send(
            DISAPPEAR,
            &SceneEntityDisappearNotify {
                disappear_type: 1,
                entity_id_list: vec![42, 999],
            },
            300,
        );

        let snapshot = fixture.snapshot();
        let entities = &snapshot["packets"][1]["body"]["entity_list"];
        assert_eq!(entities.as_array().map(Vec::len), Some(1));
        assert_eq!(entities[0]["entity_id"], 43);
        let delta = fixture.deltas(2);
        assert_eq!(delta[0]["packets"][0]["cmd"], "0x5229");
        assert_eq!(delta[0]["packets"][0]["body"]["entity_id_list"][0], 42);
        assert_eq!(
            delta[0]["packets"][0]["body"]["entity_id_list"]
                .as_array()
                .map(Vec::len),
            Some(1)
        );
    }

    #[test]
    fn a_scene_change_replaces_entities_and_a_reset_replaces_the_epoch() {
        let fixture = Fixture::new();
        fixture.enter(3, 100);
        fixture.appear(vec![entity(42, 2, "Synthetic Entity")], 200);
        fixture.send(
            TELEPORT_RESPONSE,
            &SceneTransToPointRsp {
                scene_id: 5,
                point_id: 1,
            },
            300,
        );

        let snapshot = fixture.snapshot();
        assert_eq!(snapshot["cursor"], 3);
        assert_eq!(snapshot["packets"].as_array().map(Vec::len), Some(1));
        assert_eq!(snapshot["packets"][0]["body"]["scene_id"], 5);
        let reset_delta = fixture.deltas(2);
        assert_eq!(reset_delta.len(), 1);
        assert_eq!(reset_delta[0]["kind"], "snapshot");

        fixture.0.reset();
        let reset = fixture.snapshot();
        assert_eq!(reset["epoch"], 1);
        assert_eq!(reset["cursor"], 4);
        assert_eq!(reset["player"]["uid"], "800000001");
        assert_eq!(reset["packets"].as_array().map(Vec::len), Some(0));
        assert!(fixture.0.messages_after(2).is_none());
    }

    #[test]
    fn teleporting_within_a_scene_clears_its_entities() {
        let fixture = Fixture::new();
        fixture.enter(3, 100);
        fixture.appear(vec![entity(42, 2, "Synthetic Entity")], 200);
        fixture.send(
            TELEPORT_REQUEST,
            &SceneTransToPointReq {
                point_id: 1,
                scene_id: 3,
            },
            300,
        );

        let snapshot = fixture.snapshot();
        assert_eq!(snapshot["cursor"], 3);
        assert_eq!(snapshot["packets"].as_array().map(Vec::len), Some(1));
        assert_eq!(snapshot["packets"][0]["body"]["scene_id"], 3);
        assert_eq!(fixture.deltas(2)[0]["kind"], "snapshot");
    }

    #[test]
    fn learning_the_first_scene_keeps_entities_already_announced_for_it() {
        let fixture = Fixture::new();
        fixture.appear(vec![entity(42, 2, "Synthetic Entity")], 200);
        fixture.enter(3, 300);

        let snapshot = fixture.snapshot();
        assert_eq!(snapshot["cursor"], 2);
        assert_eq!(snapshot["packets"][0]["cmd"], "0x0935");
        assert_eq!(snapshot["packets"][0]["body"]["scene_id"], 3);
        let entities = &snapshot["packets"][1]["body"]["entity_list"];
        assert_eq!(entities[0]["entity_id"], 42);

        let snapshot_delta = fixture.deltas(1);
        assert_eq!(snapshot_delta.len(), 1);
        assert_eq!(snapshot_delta[0]["kind"], "snapshot");
        assert_eq!(
            snapshot_delta[0]["packets"][1]["body"]["entity_list"][0]["entity_id"],
            42
        );
    }

    #[test]
    fn the_first_teleport_response_keeps_entities_already_announced_for_it() {
        let fixture = Fixture::new();
        fixture.appear(vec![entity(42, 2, "Synthetic Entity")], 200);
        fixture.send(
            TELEPORT_RESPONSE,
            &SceneTransToPointRsp {
                scene_id: 5,
                point_id: 1,
            },
            300,
        );

        let snapshot = fixture.snapshot();
        assert_eq!(snapshot["packets"][0]["body"]["scene_id"], 5);
        assert_eq!(
            snapshot["packets"][1]["body"]["entity_list"][0]["entity_id"],
            42
        );
    }

    #[test]
    fn a_reader_that_fell_behind_is_told_to_load_a_snapshot() {
        let fixture = Fixture::new();
        {
            let mut state = fixture.0.lock();
            for _ in 0..=HISTORY {
                state.publish_packet(QUERY_PATH, json!({}), 0);
            }
        }
        assert!(fixture.0.messages_after(0).is_none());
        assert!(
            fixture
                .0
                .messages_after(fixture.snapshot()["cursor"].as_u64().unwrap_or(0))
                .is_some()
        );
    }

    #[test]
    fn capture_status_is_published_as_a_delta() {
        let fixture = Fixture::new();
        fixture.0.set_active(true);
        let snapshot = fixture.snapshot();
        assert_eq!(snapshot["active"], true);
        assert_eq!(snapshot["cursor"], 1);
        fixture.0.set_active(true);
        assert_eq!(fixture.deltas(0).len(), 1);
        fixture.0.set_active(false);
        let deltas = fixture.deltas(1);
        assert_eq!(deltas.len(), 1);
        assert_eq!(deltas[0]["kind"], "status");
        assert_eq!(deltas[0]["active"], false);
    }

    #[test]
    fn setting_the_same_uid_does_not_publish_again() {
        let fixture = Fixture::new();
        fixture.0.set_uid(Some(800000001), 100);
        let cursor = fixture.snapshot()["cursor"].as_u64().unwrap_or(0);
        assert!(fixture.deltas(cursor).is_empty());

        fixture.0.set_uid(Some(800000002), 200);
        let deltas = fixture.deltas(cursor);
        assert_eq!(deltas.len(), 1);
        assert_eq!(deltas[0]["kind"], "snapshot");
        assert_eq!(deltas[0]["player"]["uid"], "800000002");
    }

    #[test]
    fn a_partial_motion_update_keeps_the_stored_position() {
        let fixture = Fixture::new();
        fixture.enter(3, 100);
        fixture.appear(vec![entity(42, 2, "Synthetic Entity")], 200);
        let mut partial = motion_wrapper(42);
        partial
            .motion
            .as_mut()
            .and_then(|motion| motion.motion_info.as_mut())
            .expect("motion info")
            .pos = None;
        fixture.send(
            MOTION,
            &EntityMotionSyncNotify {
                group_list: vec![EntityMotionGroup {
                    payload: Some(EntityMotionPayload {
                        r#move: Some(partial),
                    }),
                    flags: 0,
                }],
            },
            300,
        );

        let snapshot = fixture.snapshot();
        let entities = &snapshot["packets"][1]["body"]["entity_list"];
        assert_eq!(entities[0]["motion_info"]["pos"]["x"], 1.0);
    }

    #[test]
    fn completing_a_login_publishes_held_entities_under_the_new_uid() {
        let fixture = Fixture::new();
        fixture.enter(3, 100);
        fixture.appear(vec![entity(42, 2, "Synthetic Entity")], 200);

        fixture.0.set_uid(Some(800000002), 300);

        let snapshot = fixture.snapshot();
        assert_eq!(snapshot["epoch"], 0);
        assert_eq!(snapshot["cursor"], 3);
        assert_eq!(snapshot["player"]["uid"], "800000002");
        assert_eq!(snapshot["packets"].as_array().map(Vec::len), Some(2));
        assert_eq!(snapshot["packets"][0]["body"]["scene_id"], 3);
        let entities = &snapshot["packets"][1]["body"]["entity_list"];
        assert_eq!(entities[0]["entity_id"], 42);
        let delta = fixture.deltas(2);
        assert_eq!(delta.len(), 1);
        assert_eq!(delta[0]["kind"], "snapshot");
        assert_eq!(delta[0]["player"]["uid"], "800000002");
    }

    #[test]
    fn unrelated_and_malformed_commands_do_not_change_the_state() {
        let fixture = Fixture::new();
        fixture.enter(3, 100);
        fixture.0.on_commands(
            &[
                GameCommand {
                    command_id: 0x0001,
                    header_len: 0,
                    data_len: 3,
                    proto_header: Vec::new(),
                    proto_data: vec![0xff, 0xff, 0xff],
                    sent: true,
                },
                command(APPEAR, &QueryPathReq { scene_id: 9 }),
            ],
            200,
        );
        let snapshot = fixture.snapshot();
        assert_eq!(snapshot["cursor"], 1);
        assert_eq!(snapshot["packets"].as_array().map(Vec::len), Some(1));
    }
}
