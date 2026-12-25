// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * What the in-game locking works from. The bag lists 5-star artifacts in
 * order of acquisition, newest first, which is their guids from the highest
 * down: the game places a piece by it. Only 5-star pieces with a guid can be
 * found that way.
 */

import type { Artifact } from "./good"

/** Guids are u64, past a JavaScript number. */
export function byGuidDown(a: string, b: string) {
  const [x, y] = [BigInt(a), BigInt(b)]
  return x > y ? -1 : x < y ? 1 : 0
}

export function lockable(artifact: Artifact): artifact is Artifact & { guid: string } {
  return artifact.rarity === 5 && artifact.guid !== undefined && /^\d+$/.test(artifact.guid)
}

/** The account's 5-star artifacts as the bag lists them. */
export function bagOrder(artifacts: readonly Artifact[]) {
  return artifacts
    .filter(lockable)
    .map(artifact => artifact.guid)
    .sort(byGuidDown)
}

/** The picked pieces whose lock is not `lock` yet; the others need nothing. */
export function lockTargets(
  artifacts: readonly Artifact[],
  picked: ReadonlySet<string>,
  lock: boolean,
) {
  return artifacts
    .filter(artifact => lockable(artifact) && picked.has(artifact.guid) && artifact.lock !== lock)
    .map(artifact => ({ guid: artifact.guid as string, lock }))
}

/** The pieces `targets` unlocks that have a star, which the game takes with the lock. */
export function starsLost(
  artifacts: readonly Artifact[],
  targets: readonly { guid: string; lock: boolean | null }[],
) {
  const unlocked = new Set(targets.flatMap(({ guid, lock }) => (lock === false ? [guid] : [])))
  return artifacts.filter(({ guid, astralMark }) => astralMark && guid && unlocked.has(guid))
}
