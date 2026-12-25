// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { builds as data } from "@/domain/gameBuilds"
import type { Artifact, Substat } from "./good"

const table: Record<string, Record<string, readonly number[]>> = data.substatRolls

/** One roll of a substat: tier 1 to 4 (70% to 100% of the highest), and the level it came at, 0 for the start. */
export type Roll = { tier: number; level: number; value: number | undefined }

/**
 * Each substat's rolls in order, from Leyline's gi_rolls: two digits a roll, the
 * substat's index and its tier. The rolls past the starting ones came one every 4
 * levels. Undefined when the piece has no record or it does not fit its substats.
 */
export function rollHistory(
  artifact: Pick<Artifact, "rolls" | "substats" | "level" | "rarity">,
): Roll[][] | undefined {
  const { rolls, substats, level, rarity } = artifact
  if (!rolls || !/^(\d[1-4])+$/.test(rolls)) return undefined
  const pairs = rolls.match(/\d\d/g) ?? []
  const start = pairs.length - Math.floor(level / 4)
  const history: Roll[][] = substats.map(() => [])
  for (const [i, pair] of pairs.entries()) {
    const index = Number(pair[0])
    const tier = Number(pair[1])
    const substat = substats[index]
    const list = history[index]
    if (!substat || !list) return undefined
    list.push({
      tier,
      level: i < start ? 0 : (i - start + 1) * 4,
      value: table[rarity]?.[substat.key]?.[tier - 1],
    })
  }
  return history
}

/**
 * The substats as the game adds them up: its panel sums the rolls, not the rounded totals an
 * export has. As exported without a record, or where the rolls do not come to the total.
 */
export function exactSubstats(artifact: Artifact): Substat[] {
  const history = rollHistory(artifact)
  return artifact.substats.map((substat, i) => {
    const sum = history?.[i]?.reduce((total, roll) => total + (roll.value ?? Number.NaN), 0)
    const slack = substat.key.endsWith("_") ? 0.06 : 0.6
    return sum !== undefined && Math.abs(sum - substat.value) <= slack
      ? { ...substat, value: sum }
      : substat
  })
}
