// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * What putting artifacts on in the game works from. The game tells a character by the weapon it
 * wields and pieces by their guids, which only data auto sync wrote has. The character screen's
 * grid, filtered by element and weapon type, lists the party, then the characters that match by
 * level. A slot's artifact list sorted by level lists its pieces by level, rarity and set (the
 * newest first), starred ones first among those alike; the rest of their order is a guess.
 */

import type { Account } from "./account"
import { wielderKey } from "./builds"
import { type Artifact, SLOTS } from "./good"
import { characterData, lookup } from "./names"

/** A piece of a slot's list; pieces of one group cannot be told apart by the order. */
export type EquipListed = { guid: string; group: number }
/** A piece to put on, its slot (flower to circlet as 0 to 4) and the slot's list. */
export type EquipPiece = { guid: string; slot: number; list: EquipListed[] }

export type EquipJob = {
  uid: number
  /** The character to gear, by key. */
  key: string
  /** Its weapon's guid. */
  weapon: string
  /** The grid's filters, as the game lists them; no element for the Traveler. */
  element: number | null
  weaponType: number
  /** The card the character should be on, and how many there are at most. */
  card: number
  cards: number
  pieces: EquipPiece[]
  /** The characters who lose a piece to it, by key. */
  from: string[]
}

const GUID = /^\d+$/
/** The grid filter's order. */
const FILTER_ELEMENTS = ["pyro", "hydro", "dendro", "electro", "anemo", "cryo", "geo"]
const FILTER_WEAPONS = ["sword", "claymore", "bow", "polearm", "catalyst"]
/** The party, on the grid's first cards. */
const PARTY = 4

/** The set's id, newer sets higher. */
function setId(setKey: string) {
  return Number(lookup("artifactSets", setKey).icon?.match(/^UI_RelicIcon_(\d+)_\d$/)?.[1] ?? 0)
}

function byGuidDown(a: string, b: string) {
  const [x, y] = [BigInt(a), BigInt(b)]
  return x > y ? -1 : x < y ? 1 : 0
}

/** A slot's pieces as its list shows them sorted by level. */
export function levelOrder(pieces: readonly (Artifact & { guid: string })[]): EquipListed[] {
  const kind = (piece: Artifact) => [piece.level, piece.rarity, setId(piece.setKey)]
  const sorted = [...pieces].sort((a, b) => {
    const [x, y] = [kind(a), kind(b)]
    const differs = x.findIndex((value, at) => value !== y[at])
    if (differs >= 0) return (y[differs] ?? 0) - (x[differs] ?? 0)
    return (
      Number(b.astralMark) - Number(a.astralMark) ||
      (b.totalRolls ?? 0) - (a.totalRolls ?? 0) ||
      byGuidDown(a.guid, b.guid)
    )
  })
  let group = 0
  return sorted.map((piece, at) => {
    const before = sorted[at - 1]
    if (before && kind(before).some((value, of) => value !== kind(piece)[of])) group = at
    return { guid: piece.guid, group }
  })
}

function hasGuid(artifact: Artifact): artifact is Artifact & { guid: string } {
  return artifact.guid !== undefined && GUID.test(artifact.guid)
}

/**
 * The job that puts `picks` on the character `key`, without those it wears already; null when
 * the data lacks a guid it needs or the character's element or weapon type.
 */
export function equipJob(
  account: Account,
  uid: number,
  key: string,
  picks: readonly Artifact[],
): EquipJob | null {
  const wearer = wielderKey(key)
  const weapon = account.weapons.find(each => each.location === wearer)?.guid
  const { element, weapon: weaponType } = characterData(key)
  if (weapon === undefined || !GUID.test(weapon) || weaponType === undefined) return null
  const artifacts = account.artifacts.filter(hasGuid)
  if (artifacts.length !== account.artifacts.length) return null
  const traveler = wearer === "Traveler"
  // One card for the Traveler, whatever its elements; its element is not told.
  const cards = new Map(account.characters.map(each => [wielderKey(each.key), each]))
  const alike = [...cards.entries()]
    .filter(([at, each]) => {
      const data = characterData(each.key)
      const sameElement = traveler || at === "Traveler" || data.element === element
      return sameElement && data.weapon === weaponType
    })
    .sort(
      ([, a], [, b]) =>
        b.level - a.level ||
        (characterData(b.key).rarity ?? 0) - (characterData(a.key).rarity ?? 0),
    )
    .map(([at]) => at)
  const wanted = picks.filter(artifact => artifact.location !== wearer)
  const put = wanted.filter(hasGuid)
  if (put.length !== wanted.length) return null
  return {
    uid,
    key,
    weapon,
    element: traveler || element === undefined ? null : FILTER_ELEMENTS.indexOf(element),
    weaponType: FILTER_WEAPONS.indexOf(weaponType),
    card: PARTY + Math.max(0, alike.indexOf(wearer)),
    cards: PARTY + alike.length,
    pieces: put.map(artifact => ({
      guid: artifact.guid,
      slot: SLOTS.indexOf(artifact.slotKey),
      list: levelOrder(artifacts.filter(each => each.slotKey === artifact.slotKey)),
    })),
    from: [...new Set(put.map(artifact => artifact.location).filter(at => at !== ""))],
  }
}
