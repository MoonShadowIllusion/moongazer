// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** The pieces a player fixes to a character: they stay in their slots whatever else is picked. */

import { wielderKey } from "./builds"
import { type Artifact, SLOTS, type SlotKey, type Substat } from "./good"
import { list, num, record, str } from "./json"

/** A piece as saved: by the game's id, and by what it looks like for files without ids. */
export type PinnedPiece = {
  guid?: string
  setKey: string
  rarity: number
  mainStatKey: string
  level: number
  substats: Substat[]
}
/** By wielder, every Traveler being "Traveler", then by slot. */
export type Pins = Record<string, Partial<Record<SlotKey, PinnedPiece>>>

type Saved = { pins: Pins; kept: readonly string[] }
type Source = { characters: readonly { key: string }[]; artifacts: readonly Artifact[] }

const pinsOf = (pins: Pins, wielder: string) =>
  Object.hasOwn(pins, wielder) ? (pins[wielder] ?? {}) : {}

/** The piece a pin is for: by id where both have one, else the closest it can have grown into. */
function findPinned(
  { guid, ...pin }: PinnedPiece,
  slot: SlotKey,
  wielder: string,
  artifacts: readonly Artifact[],
) {
  if (guid !== undefined && artifacts.some(each => each.guid !== undefined)) {
    return artifacts.find(each => each.guid === guid)
  }
  const [closest] = artifacts
    .filter(
      each =>
        each.slotKey === slot &&
        each.setKey === pin.setKey &&
        each.rarity === pin.rarity &&
        each.mainStatKey === pin.mainStatKey &&
        each.level >= pin.level &&
        pin.substats.every(({ key, value }) =>
          substatsOf(each).some(own => own.key === key && own.value >= value - 1e-6),
        ),
    )
    .sort(
      (a, b) =>
        a.level - b.level || Number(b.location === wielder) - Number(a.location === wielder),
    )
  return closest
}

const substatsOf = ({ substats, unactivatedSubstats }: Artifact) => [
  ...substats,
  ...unactivatedSubstats,
]

/** The piece each pin is for. Of two pins for a piece, or for one just like it, the first holds it. */
function resolvePins(pins: Pins, artifacts: readonly Artifact[]) {
  let left = artifacts
  const found = new Map<string, Partial<Record<SlotKey, Artifact>>>()
  for (const wielder of Object.keys(pins)) {
    const own: Partial<Record<SlotKey, Artifact>> = {}
    for (const slot of SLOTS) {
      const pin = pinsOf(pins, wielder)[slot]
      const piece = pin && findPinned(pin, slot, wielder, left)
      if (!piece) continue
      own[slot] = piece
      left = left.filter(each => each !== piece)
    }
    found.set(wielder, own)
  }
  return found
}

/** Those kept as they are, by wielder: the first Traveler of an account stands for them all. */
function keepingOf(kept: readonly string[], characters: Source["characters"]) {
  const first = new Map<string, string>()
  for (const { key } of characters) {
    const wielder = wielderKey(key)
    if (!first.has(wielder)) first.set(wielder, key)
  }
  return new Set([...first].flatMap(([wielder, key]) => (kept.includes(key) ? [wielder] : [])))
}

/**
 * The pieces pinned to each wielder that are there to be worn, for no one else to take. A
 * character kept as it is comes first: what it wears is not to be had, nor does it take a piece off
 * another.
 */
export function heldPins({ pins, kept }: Saved, { characters, artifacts }: Source) {
  const held = new Map<string, Artifact[]>()
  const wielders = new Set(characters.map(({ key }) => wielderKey(key)))
  const keeping = keepingOf(kept, characters)
  for (const [wielder, own] of resolvePins(pins, artifacts)) {
    if (!wielders.has(wielder)) continue
    for (const slot of SLOTS) {
      const piece = own[slot]
      if (!piece) continue
      const { location } = piece
      const isOthers = location !== "" && location !== wielder
      if (isOthers && (keeping.has(location) || keeping.has(wielder))) continue
      held.set(wielder, [...(held.get(wielder) ?? []), piece])
    }
  }
  return held
}

/** A pin that does nothing now: its piece is gone, or a character kept as it is stands in the way. */
export type IdlePin = { slot: SlotKey; keptBy?: string }

export function idlePins(
  saved: Saved,
  { characters, artifacts }: Source,
  characterKey: string,
): IdlePin[] {
  const wielder = wielderKey(characterKey)
  const keeping = keepingOf(saved.kept, characters)
  const pins = pinsOf(saved.pins, wielder)
  const found = resolvePins(saved.pins, artifacts).get(wielder)
  return SLOTS.flatMap((slot): IdlePin[] => {
    if (!pins[slot]) return []
    const piece = found?.[slot]
    if (!piece) return [{ slot }]
    if (piece.location === wielder) return []
    const keptBy = keeping.has(wielder) ? wielder : piece.location
    return keeping.has(keptBy) ? [{ slot, keptBy }] : []
  })
}

/** The piece pinned to the character in a slot, whether or not it can be had now. */
export function pinnedPiece(
  pins: Pins,
  characterKey: string,
  slot: SlotKey,
  artifacts: readonly Artifact[],
) {
  return resolvePins(pins, artifacts).get(wielderKey(characterKey))?.[slot]
}

/** The pins with this piece on the character, taken off anyone else. */
export function withPin(
  pins: Pins,
  artifacts: readonly Artifact[],
  characterKey: string,
  piece: Artifact,
): Pins {
  const { guid, setKey, rarity, mainStatKey, level, slotKey } = piece
  const wielder = wielderKey(characterKey)
  let next = pins
  for (const [other, own] of resolvePins(pins, artifacts)) {
    if (own[slotKey] === piece) next = withoutPin(next, other, slotKey)
  }
  const pin = { guid, setKey, rarity, mainStatKey, level, substats: substatsOf(piece) }
  return { ...next, [wielder]: { ...pinsOf(next, wielder), [slotKey]: pin } }
}

/** The pins without the character's in a slot, or without any of its. */
export function withoutPin(pins: Pins, characterKey: string, slot?: SlotKey): Pins {
  const wielder = wielderKey(characterKey)
  const { [wielder]: own = {}, ...rest } = pins
  if (slot === undefined) return rest
  const { [slot]: _, ...left } = own
  return Object.keys(left).length > 0 ? { ...rest, [wielder]: left } : rest
}

/** The saved pins; anything malformed is dropped. */
export function parsePins(saved: unknown): Pins {
  const pins: Pins = {}
  for (const [wielder, slots] of Object.entries(record(saved) ?? {})) {
    const own: Pins[string] = {}
    for (const slot of SLOTS) {
      const pin = parsePin(record(slots)?.[slot])
      if (pin) own[slot] = pin
    }
    if (Object.keys(own).length > 0) pins[wielder] = own
  }
  return pins
}

function parsePin(saved: unknown): PinnedPiece | undefined {
  const raw = record(saved)
  const setKey = str(raw?.setKey)
  const mainStatKey = str(raw?.mainStatKey)
  const rarity = num(raw?.rarity)
  const level = num(raw?.level)
  if (setKey === undefined || mainStatKey === undefined) return undefined
  if (rarity === undefined || level === undefined) return undefined
  const substats = (list(raw?.substats) ?? []).flatMap((each): Substat[] => {
    const key = str(record(each)?.key)
    const value = num(record(each)?.value)
    return key === undefined || value === undefined ? [] : [{ key, value }]
  })
  const guid = str(raw?.guid)
  return { ...(guid !== undefined && { guid }), setKey, rarity, mainStatKey, level, substats }
}
