// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** The player's own say on artifacts, whatever their worth: to keep, or to let go. */

import type { CharacterSeeds } from "./gearSeeds"
import type { Artifact } from "./good"
import { byGuidDown, lockable } from "./ingame"
import { record } from "./json"

export type Mark = "keep" | "drop"
/** By the game's id: pieces of files without ids cannot be marked. */
export type Marks = Record<string, Mark>

export const markOf = (marks: Marks, { guid }: Pick<Artifact, "guid">): Mark | undefined =>
  guid !== undefined && Object.hasOwn(marks, guid) ? marks[guid] : undefined

/**
 * Marks a piece, or takes the mark off where it has the same one. Marks of pieces the account no
 * longer has go with it; ids grow, so those above all of its own are of a later snapshot, and stay.
 */
export function toggleMark(
  marks: Marks,
  artifacts: readonly Artifact[],
  artifact: Artifact,
  mark: Mark,
): Marks {
  if (!lockable(artifact)) return marks
  const had = new Set(artifacts.filter(lockable).map(({ guid }) => guid))
  const [newest = artifact.guid] = [...had].sort(byGuidDown)
  const { [artifact.guid]: before, ...others } = marks
  const left = Object.entries(others).filter(
    ([guid]) => had.has(guid) || byGuidDown(guid, newest) < 0,
  )
  return { ...Object.fromEntries(left), ...(before !== mark && { [artifact.guid]: mark }) }
}

/** A character's pieces worth levelling without those marked to let go. */
export function withoutDropped(found: CharacterSeeds, marks: Marks): CharacterSeeds {
  const isDropped = (artifact: Artifact) => markOf(marks, artifact) === "drop"
  const all = found.slots.flatMap(({ seeds }) => seeds)
  if (!all.some(({ artifact }) => isDropped(artifact))) return found
  // Without one of them, the others that do more only together no longer do.
  const broken = all.some(({ artifact, together }) => together && isDropped(artifact))
  return {
    ...found,
    slots: found.slots.map(slot => ({
      ...slot,
      seeds: slot.seeds
        .filter(({ artifact }) => !isDropped(artifact))
        .map(({ together, ...seed }) => ({ ...seed, ...(!broken && together && { together }) })),
    })),
  }
}

export function parseMarks(saved: unknown): Marks {
  const marks = Object.entries(record(saved) ?? {}).flatMap(([guid, mark]): [string, Mark][] =>
    /^\d+$/.test(guid) && (mark === "keep" || mark === "drop") ? [[guid, mark]] : [],
  )
  return Object.fromEntries(marks)
}
