// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * What gearing one character alone comes to, whatever the others pick, and what else could go in
 * each slot. gearSoloSearch.ts works it out, in the gear worker.
 */

import { BY_WEIGHTS } from "./gear"
import type { Reading } from "./gearJudge"
import {
  type GearPick,
  type Group,
  type MemberGear,
  type PackedPick,
  placesOf,
  type TeamOptions,
  unpackPicks,
} from "./gearTeam"
import type { Artifact, SlotKey } from "./good"

export type SoloOptions = Pick<TeamOptions, "expected"> & {
  /** Whether pieces others wear may be picked, but for those of characters kept as they are. */
  lend: boolean
}

/** A piece that could go in a slot, the other four staying. */
export type Candidate = {
  artifact: Artifact
  /** How the character does with it. */
  reading: Reading
  /** Whether it would break up the build's sets. */
  offSet: boolean
  /** Whether its main stat is not one of the build's. */
  offMain: boolean
  /** Whether it goes with the build, the ranges the player set included. */
  fits: boolean
}

export type SoloSlot = {
  slot: SlotKey
  /** How the character does with only this piece changed back to the one worn; none for one that stays. */
  back?: Reading
  /**
   * The best that fit the build, the best first, then the best that do not and still do more. The
   * piece suggested and the one worn are always there.
   */
  candidates: Candidate[]
}

export type SoloGear = {
  /** The character with the pieces suggested. */
  member: MemberGear
  /** The five with the pieces tried in place of those suggested; none when none are. */
  tried?: { picks: GearPick[]; next: Reading }
  /** One for each slot whose pieces can be compared. */
  slots: SoloSlot[]
  /** Where nothing is to change: how much more pieces others wear would do, when enough to tell. */
  lent?: number
}

/** What the list of characters says of one, geared alone. */
export type SoloMark = {
  group: Group
  /** How much more the pieces suggested do, as changeBy has it. */
  by?: number
  next: Pick<Reading, "value" | "short" | "kind" | "entry">
  /** Whether the pieces suggested are worth changing to, as improves has it. */
  improves: boolean
}

/** How much more a character has to do alone to be told of, in percent. */
const NOTABLE = 0.5

/**
 * How much more a character geared among the others would do alone, in percent; none when it is too
 * little to tell, or the two cannot be compared: by stat weights, by another build's entry, or
 * further from the Energy Recharge it needs. `stays` says it keeps the pieces worn.
 */
export function aheadAlone(member: MemberGear, alone: SoloMark, stays: boolean) {
  const { now, next = now, kept, closest } = member
  const among = stays ? now : next
  if (kept || closest || among.kind === BY_WEIGHTS || alone.next.entry !== among.entry) return
  if (among.short > alone.next.short + 1e-6 || among.value <= 0) return
  const by = (alone.next.value / among.value - 1) * 100
  return by >= NOTABLE ? by : undefined
}

type PackedSlot = Omit<SoloSlot, "candidates"> & {
  candidates: (Omit<Candidate, "artifact"> & { artifact: number })[]
}
/** As the worker sends it: pieces by their place among the account's artifacts. */
export type PackedSolo = Omit<SoloGear, "member" | "tried" | "slots"> & {
  member: Omit<MemberGear, "worn" | "picks"> & { worn: PackedPick[]; picks?: PackedPick[] }
  tried?: { picks: PackedPick[]; next: Reading }
  slots: PackedSlot[]
}

export function packSolo(solo: SoloGear, artifacts: readonly Artifact[]): PackedSolo {
  const { member, tried, slots } = solo
  const { place, pack } = placesOf(artifacts)
  return {
    ...solo,
    member: { ...member, worn: pack(member.worn), picks: member.picks && pack(member.picks) },
    tried: tried && { ...tried, picks: pack(tried.picks) },
    slots: slots.map(slot => ({
      ...slot,
      candidates: slot.candidates.map(each => ({ ...each, artifact: place(each.artifact) })),
    })),
  }
}

export function unpackSolo(packed: PackedSolo, artifacts: readonly Artifact[]): SoloGear {
  const { member, tried, slots } = packed
  const unpack = (picks: readonly PackedPick[]) => unpackPicks(picks, artifacts)
  return {
    ...packed,
    member: { ...member, worn: unpack(member.worn), picks: member.picks && unpack(member.picks) },
    tried: tried && { ...tried, picks: unpack(tried.picks) },
    slots: slots.map(slot => ({
      ...slot,
      candidates: slot.candidates.flatMap(each => {
        const artifact = artifacts[each.artifact]
        return artifact ? [{ ...each, artifact }] : []
      }),
    })),
  }
}
