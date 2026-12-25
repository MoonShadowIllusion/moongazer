// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** Which artifacts to keep, and what to do about the lock of each. */

import { GRADE_NAMES, gradeFloor, gradeOf } from "./artifactMark"
import type { Weights } from "./artifactMarkCharacters"
import { chanceAbove, upgradesLeft, wearers } from "./artifactValue"
import type { Mark } from "./gearMarks"
import { type CharacterSeeds, isSeed } from "./gearSeeds"
import type { Source } from "./gearTeam"
import type { Artifact } from "./good"

/** The grades to keep from, and the least chances to pick from. */
export const KEEP_GRADES = ["ACE", "SSS", "SS", "S", "A"] as const
export type KeepGrade = (typeof KEEP_GRADES)[number]
export const KEEP_CHANCES = [0.05, 0.1, 0.2, 0.3] as const

/** An artifact by the game's id, or by its place in a file without ids. */
export type PieceId = string
export function idsOf(artifacts: readonly Artifact[]) {
  const places = new Map(artifacts.map((artifact, place) => [artifact, `#${place}`]))
  return (artifact: Artifact): PieceId | undefined => artifact.guid ?? places.get(artifact)
}

/** The character a piece has the highest chance for. */
export type Reach = { by: string; chance: number }
/** `together`: its own chance is under the least one; it does more levelled along with others. */
export type Hope = Reach & { together: boolean }

/** Why a piece is kept, or what it is short of. Characters are by key. */
export type Reason =
  | { kind: "kept" }
  | { kind: "dropped" }
  | { kind: "worn"; by: string }
  | { kind: "star" }
  | { kind: "elixir" }
  /** Suggested for these characters, alone or with others. */
  | { kind: "used"; by: readonly string[] }
  | ({ kind: "seed" } & Hope)
  /** At its highest level, by the grade it has for the character it suits best. */
  | { kind: "grade"; grade: string; by: string | undefined }
  /** Below it, by the chance to reach the grade kept from. */
  | { kind: "reach"; chance: number; by: string | undefined }
export type Verdict = { keep: boolean; reason: Reason }

/** What is known of a piece. */
export type Facts = {
  artifact: Artifact
  mark?: Mark
  /** The characters it is suggested for. */
  used?: readonly string[]
  hope?: Hope
  reach?: Reach
  /** Its highest value to a character counted, and whose. */
  value: number
  by?: string
}

/** Whether a 5-star piece is kept: the first reason of these that holds. */
export function verdictOf(
  { artifact, mark, used = [], hope, reach, value, by }: Facts,
  { grade, chance }: { grade: string; chance: number },
): Verdict {
  const kept = (reason: Reason): Verdict => ({ keep: true, reason })
  if (mark === "keep") return kept({ kind: "kept" })
  if (mark === "drop") return { keep: false, reason: { kind: "dropped" } }
  if (artifact.location !== "") return kept({ kind: "worn", by: artifact.location })
  if (artifact.astralMark) return kept({ kind: "star" })
  if (artifact.elixirCrafted) return kept({ kind: "elixir" })
  if (used.length > 0) return kept({ kind: "used", by: used })
  if (hope) return kept({ kind: "seed", ...hope })
  if (upgradesLeft(artifact) === 0) {
    const own = gradeOf(value)
    return {
      keep: GRADE_NAMES.indexOf(own) <= GRADE_NAMES.indexOf(grade),
      reason: { kind: "grade", grade: own, by },
    }
  }
  const odds = reach?.chance ?? 0
  return { keep: odds >= chance, reason: { kind: "reach", chance: odds, by: reach?.by ?? by } }
}

export const TIDY_GROUPS = ["lock", "unlock", "drop", "feed", "all"] as const
/** To lock, to unlock, marked to let go, to level others with, and every piece. */
export type TidyGroup = (typeof TIDY_GROUPS)[number]

type Judged = Verdict & Pick<Facts, "artifact" | "mark">

/** What to change about a piece's lock. Equipped and starred pieces are never unlocked. */
export function lockChange({ artifact, keep }: Judged): "lock" | "unlock" | undefined {
  const { lock, location, astralMark } = artifact
  if (keep) return lock ? undefined : "lock"
  return lock && location === "" && !astralMark ? "unlock" : undefined
}

export function isInGroup(group: TidyGroup, judged: Judged) {
  const { artifact, mark, keep } = judged
  if (group === "all") return true
  if (group === "drop") return mark === "drop"
  if (group === "feed") return !keep && !artifact.lock && artifact.location === ""
  return lockChange(judged) === group
}

/** The piece picked, and what the list was narrowed down to at the time. */
export type Picked = { id: PieceId; listed: string }

/**
 * The row to open: the one picked, else the first. Marked out of the list it stays open while that
 * is narrowed down as before, so that a second press cannot mark another piece.
 */
export function openedOf<T extends { id: PieceId }>(
  rows: readonly T[],
  visible: readonly T[],
  picked: Picked | undefined,
  listed: string,
) {
  const among = picked?.listed === listed ? rows : visible
  return among.find(({ id }) => id === picked?.id) ?? visible[0]
}

/** For each piece worth levelling for one of these characters, the one it has the best chance for. */
export function hopesOf(found: Iterable<CharacterSeeds & { character: string }>, least: number) {
  const hopes = new Map<Artifact, Hope>()
  for (const { character, slots } of found) {
    for (const seed of slots.flatMap(({ seeds }) => seeds)) {
      const { artifact, chance } = seed
      if (!isSeed(seed, least)) continue
      const hope = { by: character, chance, together: chance < least }
      const best = hopes.get(artifact)
      if (!best || hope.chance > best.chance) hopes.set(artifact, hope)
    }
  }
  return hopes
}

/** By its place, the best chance each 5-star piece below its highest level has to reach a grade. */
export function reachOf(
  account: Source,
  weights: Readonly<Record<string, Weights>>,
  characterKeys: readonly string[],
  grade: string,
): [number, Reach][] {
  // Just under it, as the chance is that of ending above.
  const floor = gradeFloor(grade) - 1e-6
  const counted = wearers(account, weights).filter(({ character }) =>
    characterKeys.includes(character.key),
  )
  return account.artifacts.flatMap((artifact, place): [number, Reach][] => {
    if (artifact.rarity !== 5 || upgradesLeft(artifact) === 0) return []
    let best: Reach | undefined
    for (const { character, scorer } of counted) {
      const chance = chanceAbove(scorer, artifact, floor)
      if (chance > (best?.chance ?? 0)) best = { by: character.key, chance }
    }
    return best ? [[place, best]] : []
  })
}
