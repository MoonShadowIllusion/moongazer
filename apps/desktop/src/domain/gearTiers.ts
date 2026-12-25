// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * The tiers characters are ranked in for gearing. They pick tier by tier from the first, and
 * within a tier by element, as the board that ranks them lays them out: a row for each tier, a
 * column for each element.
 */

import { elementOf } from "./builds"
import { ELEMENTS, type Element } from "./elements"
import { TIER_COUNT } from "./gear"

type Tiers = readonly (readonly string[])[]

/** The board's columns: the elements, then one for characters whose element is not known. */
export const COLUMNS: readonly (Element | null)[] = [...ELEMENTS, null]

/** The column a character stands in. */
export function columnOf(characterKey: string): Element | null {
  return elementOf(characterKey) ?? null
}

/** The tier a character is ranked in, from 0; -1 for one that is not ranked. */
export function tierOf(tiers: Tiers, characterKey: string) {
  return tiers.findIndex(tier => tier.includes(characterKey))
}

/** A tier's characters as the board shows them: by column, each column in the order saved. */
function byColumn(tier: readonly string[]) {
  return COLUMNS.flatMap(column => tier.filter(key => columnOf(key) === column))
}

/** The ranked characters from the first to pick. */
export function pickOrder(tiers: Tiers): string[] {
  return tiers.flatMap(byColumn)
}

/**
 * The tiers with a character put in one of them, before another character of that tier or
 * after the tier's last; with `tier` null, taken out of them all.
 */
export function placeInTier(
  tiers: Tiers,
  characterKey: string,
  tier: number | null,
  before?: string,
): string[][] {
  return Array.from({ length: TIER_COUNT }, (_, index) => {
    const rest = (tiers[index] ?? []).filter(key => key !== characterKey)
    if (index !== tier) return rest
    const at = before === undefined ? -1 : rest.indexOf(before)
    return at < 0 ? [...rest, characterKey] : rest.toSpliced(at, 0, characterKey)
  })
}

/** A tier's characters of one column, in the order saved. */
function cellOf(tiers: Tiers, tier: number, characterKey: string) {
  const column = columnOf(characterKey)
  return (tiers[tier] ?? []).filter(key => columnOf(key) === column)
}

/**
 * The tiers with a character let go in a tier's row, over another character or none. Over one
 * of its column in that tier it goes before that one, or after it when it stood before it
 * there, so it passes the one it is let go on; else after the tier's last.
 */
export function dropInTier(
  tiers: Tiers,
  characterKey: string,
  tier: number,
  over: string | null,
): string[][] {
  const cell = cellOf(tiers, tier, characterKey)
  const at = over === null ? -1 : cell.indexOf(over)
  if (at < 0) return placeInTier(tiers, characterKey, tier)
  const from = cell.indexOf(characterKey)
  return placeInTier(tiers, characterKey, tier, from >= 0 && from < at ? cell[at + 1] : cell[at])
}

/**
 * The tiers with a character moved one place within its tier and column: `step` -1 towards the
 * first to pick, 1 away from it. As they were for one at the end, or not ranked. Only the
 * characters `shown` count as places: the tiers may name some the board does not show.
 */
export function stepInTier(
  tiers: Tiers,
  characterKey: string,
  step: -1 | 1,
  shown: (characterKey: string) => boolean = () => true,
): string[][] {
  const tier = tierOf(tiers, characterKey)
  const cell = cellOf(tiers, tier, characterKey).filter(shown)
  const at = cell.indexOf(characterKey)
  const other = cell[at + step]
  if (other === undefined) return tiers.map(each => [...each])
  // Before the one it passes, or before the one after that.
  return placeInTier(tiers, characterKey, tier, step < 0 ? other : cell[at + 2])
}
