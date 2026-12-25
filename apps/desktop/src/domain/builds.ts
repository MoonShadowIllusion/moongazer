// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * Build data the character and artifact pages need, from the table `cargo
 * xtask gen-data` builds: which talents constellations raise, and artifact
 * main stat values. Also the level caps derived from GOOD data.
 */

import { type Element, isElement } from "./elements"
import { builds as data } from "./gameBuilds"
import type { Character, Talents } from "./good"

export type TalentKey = keyof Talents

const TALENT_KEYS: readonly TalentKey[] = ["auto", "skill", "burst"]

type Table = {
  elements: Record<string, string>
  talentBoosts: Record<string, string[]>
  mainStats: Record<string, Record<string, number[]>>
}

const table: Table = data

/** Level caps by ascension phase 0 to 6. */
const LEVEL_CAPS = [20, 40, 50, 60, 70, 80, 90]

/**
 * The level cap of an ascension phase. A character past 90 has no further phase (it stays at 6)
 * and is raised to 95, then 100: its `level` says which of those caps it is under.
 */
export function levelCap(ascension: number, level = 0) {
  if (level > 95) return 100
  if (level > 90) return 95
  return LEVEL_CAPS[Math.min(Math.max(ascension, 0), LEVEL_CAPS.length - 1)] ?? 90
}

/** The talents constellations 3 and 5 raise by three levels, in that order. */
export function talentBoosts(key: string): TalentKey[] {
  const boosts = table.talentBoosts[key] ?? []
  return TALENT_KEYS.filter(talent => boosts.includes(talent)).sort(
    (a, b) => boosts.indexOf(a) - boosts.indexOf(b),
  )
}

export type TalentLevel = { base: number; total: number; boosted: boolean }

/** Each talent's level with the +3 of the constellations reached; exports give the base. */
export function talentLevels(character: Character): Record<TalentKey, TalentLevel> {
  const [third, fifth] = talentBoosts(character.key)
  const boosted = (talent: TalentKey) =>
    (third === talent && character.constellation >= 3) ||
    (fifth === talent && character.constellation >= 5)
  const level = (talent: TalentKey): TalentLevel => {
    const base = character.talent[talent]
    const up = boosted(talent)
    return { base, total: up ? base + 3 : base, boosted: up }
  }
  return { auto: level("auto"), skill: level("skill"), burst: level("burst") }
}

/** An artifact's main stat value at its level, in GOOD's units (percent for keys ending in _). */
export function mainStatValue(rarity: number, key: string, level: number) {
  return table.mainStats[String(rarity)]?.[key]?.[level]
}

/** "46.6%" for percentage stats (keys ending in _), "4,780" for flat ones. */
export function formatStat(key: string, value: number) {
  return key.endsWith("_") ? `${value.toFixed(1)}%` : Math.round(value).toLocaleString("en-US")
}

/** A character's element; none for the Manekins and for newer keys. */
export function elementOf(characterKey: string): Element | undefined {
  const element = Object.hasOwn(table.elements, characterKey)
    ? table.elements[characterKey]
    : undefined
  return isElement(element) ? element : undefined
}

/** Weapons and artifacts name any Traveler just "Traveler". */
export function wielderKey(characterKey: string) {
  return characterKey.startsWith("Traveler") ? "Traveler" : characterKey
}
