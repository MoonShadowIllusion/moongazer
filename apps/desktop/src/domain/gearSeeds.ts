// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * Which pieces below their highest level are worth levelling for a character: the chance that one
 * ends up doing more than the piece suggested for its slot. gearSeedSearch.ts works it out, in the
 * gear worker.
 */

import type { Reading } from "./gearJudge"
import { placesOf } from "./gearTeam"
import type { Artifact, SlotKey } from "./good"

/** How much more a character does: on average, of the ways that do more. */
export type SeedGain = {
  /** As changeBy has it: percent, or rolls for BY_WEIGHTS. */
  by: number
  /** The Energy Recharge made up, in percent, where the five fall short of what is needed. */
  recharge?: number
}

export type Seed = {
  artifact: Artifact
  /** How likely it is to do more than the piece suggested, the other four staying. */
  chance: number
  /** None where nothing tried does more. */
  gain?: SeedGain
  /** What the five of which it is one come to, for a piece that takes others along to do more. */
  together?: SeedGain
}

export type SeedSlot = {
  slot: SlotKey
  /** The piece suggested. */
  current: Artifact
  /** Every piece tried, most of them with no chance. */
  seeds: Seed[]
}

export type CharacterSeeds = {
  /** What the five suggested were picked by: a build's id, CURRENT or ANY. */
  by: string
  /** What the number compared is. */
  kind: Reading["kind"]
  /** The pieces suggested for the character alone; fewer than five leave nothing to compare with. */
  five: Artifact[]
  /** One for each slot whose pieces can be compared. */
  slots: SeedSlot[]
}

/** The least chances to pick from, and how many levelled pieces a slot tells to stop at. */
export const CHANCES = [0.02, 0.05, 0.1, 0.2] as const
const STOPPED = 2

/** Whether a piece is worth levelling for the character. */
export const isSeed = ({ chance, together }: Seed, least: number) => chance >= least || !!together

/** Those that make up Energy Recharge first, then by what they can be expected to add. */
function bySeed(a: Seed, b: Seed) {
  const worth = (seed: Seed, of: "recharge" | "by") => seed.chance * (seed.gain?.[of] ?? 0)
  return worth(b, "recharge") - worth(a, "recharge") || worth(b, "by") - worth(a, "by")
}

/** What a slot lists for the least chance picked. */
export function seedList({ seeds }: SeedSlot, least: number) {
  const likely = seeds.filter(seed => seed.chance >= least).sort(bySeed)
  const along = seeds.filter(seed => seed.chance < least && seed.together)
  // The two rolls an elixir's piece is sure of are not in the chance, which is therefore too low.
  const stopped = seeds
    .filter(seed => !isSeed(seed, least) && seed.artifact.level > 0 && !seed.artifact.elixirCrafted)
    .sort((a, b) => b.artifact.level - a.artifact.level)
    .slice(0, STOPPED)
  return {
    seeds: [...likely, ...along],
    stopped,
    below: seeds.length - likely.length - along.length,
  }
}

/** How many pieces are worth levelling for the character. */
export const seedCount = ({ slots }: CharacterSeeds, least: number) =>
  slots.reduce((count, { seeds }) => count + seeds.filter(seed => isSeed(seed, least)).length, 0)

/** As the worker sends it: pieces by their place among the account's artifacts. */
export type PackedSeeds = Omit<CharacterSeeds, "five" | "slots"> & {
  five: number[]
  slots: (Omit<SeedSlot, "current" | "seeds"> & {
    current: number
    seeds: (Omit<Seed, "artifact"> & { artifact: number })[]
  })[]
}

export function packSeeds(found: CharacterSeeds, artifacts: readonly Artifact[]): PackedSeeds {
  const { place } = placesOf(artifacts)
  return {
    ...found,
    five: found.five.map(place),
    slots: found.slots.map(slot => ({
      ...slot,
      current: place(slot.current),
      seeds: slot.seeds.map(seed => ({ ...seed, artifact: place(seed.artifact) })),
    })),
  }
}

export function unpackSeeds(packed: PackedSeeds, artifacts: readonly Artifact[]): CharacterSeeds {
  return {
    ...packed,
    five: packed.five.flatMap(place => artifacts[place] ?? []),
    slots: packed.slots.flatMap(slot => {
      const current = artifacts[slot.current]
      const seeds = slot.seeds.flatMap(seed => {
        const artifact = artifacts[seed.artifact]
        return artifact ? [{ ...seed, artifact }] : []
      })
      return current ? [{ ...slot, current, seeds }] : []
    }),
  }
}
