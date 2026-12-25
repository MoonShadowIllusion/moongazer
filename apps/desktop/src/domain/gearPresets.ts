// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * The default builds from Moongazer's server, read so that newer data does not break this version:
 * what it does not know is left out, and the rest used.
 */

import { WEIGHTED } from "./artifactMark"
import { builds as data } from "./gameBuilds"
import { names } from "./gameData"
import {
  BUNDLED_PRESETS,
  MAIN_OPTIONS,
  type MainSlot,
  PRESET_TAGS,
  type Preset,
  type Presets,
} from "./gear"

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value)

/** The main stats known of those a slot asks for; none when it knows none of them. */
function mainsOf(mains: Record<string, unknown>, slot: MainSlot): string[] | undefined {
  const asked = mains[slot]
  if (!Array.isArray(asked)) return undefined
  const known = asked.filter(stat => MAIN_OPTIONS[slot].includes(stat))
  return known.length === 0 && asked.length > 0 ? undefined : known
}

const isSet = (key: unknown) => typeof key === "string" && Object.hasOwn(names.artifactSets, key)

/** The sets a build picks from and how they are worn: two known sets or more, each once. */
function wearOf(sets: unknown, pieces: unknown): Pick<Preset, "sets" | "pieces"> | undefined {
  if (!Array.isArray(sets) || sets.length < 2 || new Set(sets).size < sets.length) return undefined
  return sets.every(isSet) && (pieces === 2 || pieces === 4) ? { sets, pieces } : undefined
}

/** One build, or none when it cannot be used as it was meant. */
function presetOf(item: unknown): Preset[] {
  if (!isRecord(item) || !isRecord(item.mains) || !isRecord(item.weights)) return []
  const { id, set, sets, pieces, entry, erFloor, erFloorAt, role } = item
  if (typeof id !== "string" || typeof set !== "string") return []
  // With sets to pick from, `set` is for versions that do not read them and may name none.
  const many = sets !== undefined || pieces !== undefined
  const wear = many ? wearOf(sets, pieces) : {}
  if (!wear || !(many || isSet(set))) return []
  const sands = mainsOf(item.mains, "sands")
  const goblet = mainsOf(item.mains, "goblet")
  const circlet = mainsOf(item.mains, "circlet")
  if (!sands || !goblet || !circlet) return []
  const weights: Preset["weights"] = {}
  for (const stat of WEIGHTED) {
    const weight = item.weights[stat]
    if (isNumber(weight)) weights[stat] = weight
  }
  const steps = (Array.isArray(erFloorAt) ? erFloorAt : []).flatMap(step =>
    isRecord(step) && isNumber(step.constellation)
      ? [
          {
            constellation: step.constellation,
            ...(isNumber(step.erFloor) && { erFloor: step.erFloor }),
          },
        ]
      : [],
  )
  const tags = (Array.isArray(item.tags) ? item.tags : []).filter(tag => PRESET_TAGS.includes(tag))
  return [
    {
      id,
      set,
      ...wear,
      ...(tags.length > 0 && { tags }),
      mains: { sands, goblet, circlet },
      // One miao-plugin does not have here gives way to its default when the entry is looked up.
      ...(typeof entry === "string" && { entry }),
      ...(isNumber(erFloor) && { erFloor }),
      ...(steps.length > 0 && { erFloorAt: steps }),
      weights,
      ...(typeof role === "string" && { role }),
    },
  ]
}

/**
 * The default builds to go by: those from the server, unless the ones that came with this version
 * are newer, as after an update while offline.
 */
export function presetsFrom(index: {
  version: string
  updatedAt: string
  presets: Record<string, unknown>
}): Presets {
  const { version, updatedAt, presets } = index
  if (version === BUNDLED_PRESETS.version) return BUNDLED_PRESETS
  if (!(Date.parse(updatedAt) > Date.parse(BUNDLED_PRESETS.updatedAt))) return BUNDLED_PRESETS
  const byCharacter = Object.entries(presets).flatMap(([key, list]) => {
    if (!Object.hasOwn(data.characterStats, key) || !Array.isArray(list)) return []
    const known = list.flatMap(presetOf)
    return known.length > 0 ? [[key, known] as const] : []
  })
  if (byCharacter.length === 0) return BUNDLED_PRESETS
  return { version, updatedAt, byCharacter: Object.fromEntries(byCharacter) }
}
