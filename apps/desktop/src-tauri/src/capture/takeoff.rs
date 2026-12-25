// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! Artifacts taken off with nothing put on in their place. The game says each
//! gear change in one notify (7.2 command 5724): the character's guid, the
//! slot, the piece's guid and its item id, with the piece as the scene shows
//! it nested. A slot left empty is the same notify with the character and the
//! slot alone, which upstream leaves unread.
//!
//! Hundreds of messages are a guid and a small number, so what is left out is
//! only believed of the notify's own command, which changes every patch: it
//! is learned from the whole ones, and the game sends one for each party
//! member's weapon on entering the world.

use std::collections::{HashMap, HashSet};

use base64::Engine as _;
use base64::prelude::BASE64_STANDARD;
use serde::Deserialize;
use teyvatme_core::player_data::{ExportReport, ExportSettings, PlayerData};
use teyvatme_protocol::r#gen::protos::AvatarInfo;
use teyvatme_protocol::{FlatMessage, parse_avatar_info};

use super::anecdotes::{Value, parse};

/// Guids are minted as `(uid << 32) + counter`.
const MIN_GUID: u64 = 1 << 32;

/// The artifact slots by the game's number, from 1, as the export names them;
/// 6 is the weapon, which cannot be taken off.
const SLOTS: [&str; 5] = ["flower", "plume", "sands", "goblet", "circlet"];
const WEAPON: u64 = 6;

/// The fields of the gear notify that name the character and the slot.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Layout {
    character: u32,
    slot: u32,
}

/// The gear notify's layout, by command id.
#[derive(Default)]
pub struct TakeOffs(HashMap<u16, Layout>);

impl TakeOffs {
    /// Remembers how a whole gear notify is laid out.
    pub fn learn(&mut self, command: u16, flat: &FlatMessage) {
        if let Some(layout) = layout(flat) {
            self.0.insert(command, layout);
        }
    }

    /// The character's guid and the slot it left empty, when `flat` says so.
    pub fn read(&self, command: u16, flat: &FlatMessage) -> Option<(u64, &'static str)> {
        let layout = self.0.get(&command)?;
        if flat.varints.len() != 2 || !flat.maps.is_empty() || !flat.nested.is_empty() {
            return None;
        }
        let field = |number: u32| {
            let mut found = flat.varints.iter().filter(|(field, _)| *field == number);
            found.next().map(|(_, value)| *value)
        };
        let slot = usize::try_from(field(layout.slot)?).ok()?.checked_sub(1)?;
        Some((field(layout.character)?, SLOTS.get(slot).copied()?))
    }
}

/// The layout of a whole gear notify: two guids, the slot and an item id, and
/// one nested message that names the piece's guid again.
fn layout(flat: &FlatMessage) -> Option<Layout> {
    let ([(_, nested)], 4, true) = (
        flat.nested.as_slice(),
        flat.varints.len(),
        flat.maps.is_empty(),
    ) else {
        return None;
    };
    let nested = parse(nested)?;
    let in_nested = |guid: u64| {
        nested
            .iter()
            .any(|field| matches!(field.value, Value::Varint(value) if value == guid))
    };
    let (guids, numbers): (Vec<_>, Vec<_>) = flat
        .varints
        .iter()
        .copied()
        .partition(|(_, value)| *value >= MIN_GUID);
    let character = match guids.as_slice() {
        [a, b] if in_nested(b.1) && !in_nested(a.1) => a.0,
        [a, b] if in_nested(a.1) && !in_nested(b.1) => b.0,
        _ => return None,
    };
    let slot = match numbers.as_slice() {
        [a, b] if a.1 <= WEAPON && b.1 > WEAPON => a.0,
        [a, b] if b.1 <= WEAPON && a.1 > WEAPON => b.0,
        _ => return None,
    };
    Some(Layout { character, slot })
}

/// Takes what the character wears in `slot` off it; false when it is not held
/// or wears nothing there, as when the piece went to another character first.
pub fn apply(player: &mut PlayerData, character: u64, slot: &str) -> bool {
    let Some(mut info) = held(player, character) else {
        return false;
    };
    let in_slot: HashSet<u64> = player
        .export_genshin_optimizer_artifacts(
            &ExportSettings::for_tracker(),
            &mut ExportReport::default(),
        )
        .into_iter()
        .filter(|artifact| artifact.slot_key == slot)
        .filter_map(|artifact| artifact.gi_guid?.parse().ok())
        .collect();
    let worn = info.equip_guid_list.len();
    info.equip_guid_list.retain(|guid| !in_slot.contains(guid));
    if info.equip_guid_list.len() == worn {
        return false;
    }
    player.process_characters(&[info]);
    true
}

/// The held character with this guid and the gear it wears, which upstream
/// keeps private but for its hand-over's JSON.
fn held(player: &PlayerData, guid: u64) -> Option<AvatarInfo> {
    #[derive(Deserialize)]
    struct Held {
        /// Avatar id and `AvatarInfo` bytes, base64.
        characters: Vec<(u32, String)>,
        /// Who wears a piece, by its guid.
        character_equip_guid_map: HashMap<u64, u32>,
    }
    let json = serde_json::to_vec(&player.handover()).ok()?;
    let held: Held = serde_json::from_slice(&json).ok()?;
    let mut info = held
        .characters
        .iter()
        .filter_map(|(_, info)| parse_avatar_info(&BASE64_STANDARD.decode(info).ok()?))
        .find(|info| info.guid == guid)?;
    // Its own list can still name a piece another character was since sent
    // with.
    info.equip_guid_list
        .retain(|piece| held.character_equip_guid_map.get(piece) == Some(&info.avatar_id));
    Some(info)
}

#[cfg(test)]
pub(super) mod tests {
    use teyvatme_game_data::AnimeGameData;
    use teyvatme_protocol::GameCommand;
    use teyvatme_protocol::r#gen::protos::{Equip, Item, Reliquary, Weapon};

    use super::*;

    const UID: u64 = 100_000_001;
    const COMMAND: u16 = 5724;
    /// Two characters, and their gear.
    pub const LUMINE: u64 = 1;
    const AMBER: u64 = 2;
    pub const FLOWER: u64 = 11;
    const CIRCLET: u64 = 12;
    pub const SWORD: u64 = 13;
    const OTHER_FLOWER: u64 = 21;

    fn guid(counter: u64) -> u64 {
        (UID << 32) + counter
    }

    fn varint(mut value: u64) -> Vec<u8> {
        let mut bytes = Vec::new();
        while value >= 0x80 {
            bytes.push(u8::try_from(value & 0x7F).unwrap() | 0x80);
            value >>= 7;
        }
        bytes.push(u8::try_from(value).unwrap());
        bytes
    }

    /// The whole notify, its piece as the scene shows it.
    pub fn put_on(character: u64, slot: u64, piece: u64, item_id: u64) -> FlatMessage {
        let mut nested = Vec::new();
        for (field, value) in [(1_u8, 16_777_400), (2, guid(piece)), (3, item_id)] {
            nested.push(field << 3);
            nested.extend(varint(value));
        }
        FlatMessage {
            varints: vec![
                (9, item_id),
                (12, slot),
                (11, guid(piece)),
                (10, guid(character)),
            ],
            nested: vec![(4, nested)],
            ..FlatMessage::default()
        }
    }

    pub fn emptied(character: u64, slot: u64) -> FlatMessage {
        FlatMessage {
            varints: vec![(12, slot), (10, guid(character))],
            ..FlatMessage::default()
        }
    }

    fn learned() -> TakeOffs {
        let mut takeoffs = TakeOffs::default();
        takeoffs.learn(COMMAND, &put_on(LUMINE, WEAPON, SWORD, 11_101));
        takeoffs
    }

    /// `flat` as the game sends it.
    pub fn message(flat: &FlatMessage) -> GameCommand {
        let mut proto_data = Vec::new();
        for (field, value) in &flat.varints {
            proto_data.extend(varint(u64::from(*field) << 3));
            proto_data.extend(varint(*value));
        }
        for (field, body) in &flat.nested {
            proto_data.extend(varint(u64::from(*field) << 3 | 2));
            proto_data.extend(varint(body.len() as u64));
            proto_data.extend(body);
        }
        GameCommand {
            command_id: COMMAND,
            header_len: 0,
            data_len: u32::try_from(proto_data.len()).unwrap(),
            proto_header: Vec::new(),
            proto_data,
            sent: false,
        }
    }

    pub fn player() -> PlayerData {
        let database = serde_json::json!({
            "version": 0, "git_hash": "", "affix_map": {}, "material_map": {},
            "property_map": { "10001": "Hp" }, "set_map": {}, "skill_element_map": {},
            "skill_type_map": {}, "tps_avatar_id_female": null, "tps_avatar_id_male": null,
            "character_map": { "10000021": "Amber", "10000007": "Lumine" },
            "weapon_map": { "11101": { "name": "Test Sword", "rarity": 1 } },
            "artifact_map": {
                "81544": { "set": "Test Set", "slot": "Flower", "rarity": 5 },
                "81534": { "set": "Test Set", "slot": "Circlet", "rarity": 5 },
            },
        });
        let data = AnimeGameData::new_from_reader(database.to_string().as_bytes()).unwrap();
        let mut player = PlayerData::new(data);
        let item = |counter: u64, item_id: u32| {
            let mut equip = Equip::new();
            if item_id == 11_101 {
                equip.set_weapon(Weapon::new());
            } else {
                let mut piece = Reliquary::new();
                piece.level = 1;
                piece.main_prop_id = 10_001;
                equip.set_reliquary(piece);
            }
            let mut item = Item::new();
            item.item_id = item_id;
            item.guid = guid(counter);
            item.set_equip(equip);
            item
        };
        player.process_items(&[
            item(FLOWER, 81_544),
            item(CIRCLET, 81_534),
            item(SWORD, 11_101),
            item(OTHER_FLOWER, 81_544),
        ]);
        let character = |avatar_id: u32, counter: u64, gear: &[u64]| {
            let mut info = AvatarInfo::new();
            info.avatar_id = avatar_id;
            info.avatar_type = 1;
            info.guid = guid(counter);
            info.equip_guid_list = gear.iter().map(|counter| guid(*counter)).collect();
            info
        };
        player.process_characters(&[
            character(10_000_007, LUMINE, &[FLOWER, CIRCLET, SWORD]),
            character(10_000_021, AMBER, &[OTHER_FLOWER]),
        ]);
        player
    }

    /// Who wears the piece, by the export.
    pub fn wearer(player: &PlayerData, piece: u64) -> String {
        player
            .export_genshin_optimizer_artifacts(
                &ExportSettings::for_tracker(),
                &mut ExportReport::default(),
            )
            .into_iter()
            .find(|artifact| artifact.gi_guid == Some(guid(piece).to_string()))
            .expect("the piece is exported")
            .location
    }

    #[test]
    fn a_slot_left_empty_is_read_by_the_notify_learned() {
        let takeoffs = learned();
        assert_eq!(
            takeoffs.read(COMMAND, &emptied(LUMINE, 1)),
            Some((guid(LUMINE), "flower"))
        );
        assert_eq!(
            takeoffs.read(COMMAND, &emptied(AMBER, 5)),
            Some((guid(AMBER), "circlet"))
        );
        // A weapon always stays, and there is no slot 0 or 7.
        for slot in [0, 6, 7] {
            assert_eq!(takeoffs.read(COMMAND, &emptied(LUMINE, slot)), None);
        }
    }

    #[test]
    fn what_only_looks_like_it_is_left_alone() {
        let takeoffs = learned();
        // The same words of another command, and before any whole notify.
        assert_eq!(takeoffs.read(5674, &emptied(LUMINE, 1)), None);
        assert_eq!(TakeOffs::default().read(COMMAND, &emptied(LUMINE, 1)), None);
        // Whole, on other fields, or with more to say.
        assert_eq!(
            takeoffs.read(COMMAND, &put_on(LUMINE, 1, FLOWER, 81_544)),
            None
        );
        let mut moved = emptied(LUMINE, 1);
        moved.varints[0].0 = 9;
        assert_eq!(takeoffs.read(COMMAND, &moved), None);
        let mut more = emptied(LUMINE, 1);
        more.nested.push((4, vec![8, 1]));
        assert_eq!(takeoffs.read(COMMAND, &more), None);
    }

    #[test]
    fn a_layout_is_learned_only_with_the_piece_named_again() {
        let mut unnamed = put_on(LUMINE, 6, SWORD, 11_101);
        unnamed.nested[0].1 = vec![8, 1];
        assert_eq!(layout(&unnamed), None);
        assert_eq!(
            layout(&put_on(AMBER, 1, FLOWER, 81_544)),
            Some(Layout {
                character: 10,
                slot: 12
            })
        );
    }

    #[test]
    fn pieces_taken_off_one_after_another_leave_the_rest_on() {
        let mut player = player();
        assert_eq!(wearer(&player, FLOWER), "Lumine");
        assert!(apply(&mut player, guid(LUMINE), "flower"));
        assert_eq!(wearer(&player, FLOWER), "");
        assert_eq!(wearer(&player, CIRCLET), "Lumine");
        assert_eq!(wearer(&player, OTHER_FLOWER), "Amber");
        assert!(apply(&mut player, guid(LUMINE), "circlet"));
        assert_eq!(wearer(&player, CIRCLET), "");
        // Said again, or of a slot already empty or a character not held.
        assert!(!apply(&mut player, guid(LUMINE), "circlet"));
        assert!(!apply(&mut player, guid(LUMINE), "sands"));
        assert!(!apply(&mut player, guid(99), "flower"));
        assert_eq!(wearer(&player, OTHER_FLOWER), "Amber");
    }

    #[test]
    fn a_piece_moved_to_another_character_stays_there() {
        let mut player = player();
        // Lumine's circlet goes to Amber, who had none; then the game says
        // Lumine's slot is empty.
        assert!(
            player
                .apply_avatar_change(&put_on(AMBER, 5, CIRCLET, 81_534))
                .is_some()
        );
        assert!(!apply(&mut player, guid(LUMINE), "circlet"));
        assert_eq!(wearer(&player, CIRCLET), "Amber");
        // Sent with her gear instead, which leaves Lumine's list as it was:
        // another piece off Lumine does not bring the circlet back.
        let mut player = self::player();
        let mut amber = held(&player, guid(AMBER)).unwrap();
        amber.equip_guid_list.push(guid(CIRCLET));
        player.process_characters(&[amber]);
        assert!(apply(&mut player, guid(LUMINE), "flower"));
        assert_eq!(wearer(&player, CIRCLET), "Amber");
        // Taken off and put on again.
        assert!(apply(&mut player, guid(AMBER), "circlet"));
        assert!(
            player
                .apply_avatar_change(&put_on(LUMINE, 5, CIRCLET, 81_534))
                .is_some()
        );
        assert_eq!(wearer(&player, CIRCLET), "Lumine");
    }
}
