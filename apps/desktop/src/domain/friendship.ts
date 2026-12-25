// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { planner } from "@/domain/gameData"

export const MAX_FRIENDSHIP = 10
const DAY = 86_400_000

/** A character's friendship at a moment: its level and the EXP into that level. */
export type FriendshipPoint = { at: number; level: number; exp: number }

/** The EXP gained from level 1 to `level` with `exp` into it. */
function total(level: number, exp: number) {
  return planner.friendshipExp.slice(0, level - 1).reduce((sum, need) => sum + need, 0) + exp
}

const TO_MAX = total(MAX_FRIENDSHIP, 0)

/**
 * How far into its level a character below 10 is, in whole percent (floored, so 100 never
 * shows before the level is reached), and the EXP left to 10. None at 10 or past the table.
 */
export function friendshipProgress(level: number, exp: number) {
  const need = planner.friendshipExp[level - 1]
  if (level < 1 || need === undefined) return undefined
  const into = Math.min(exp, need)
  return { percent: Math.floor((into / need) * 100), left: TO_MAX - total(level, into) }
}

/**
 * The days until 10, at the pace since the earliest of `history` at least a day before `now`
 * (the character's own points, in any order). Undefined when there is no such point, or no EXP
 * was gained since: no number is better than a made-up one.
 */
export function daysToMaxFriendship(now: FriendshipPoint, history: readonly FriendshipPoint[]) {
  const progress = friendshipProgress(now.level, now.exp)
  if (!progress) return undefined
  const base = history.reduce<FriendshipPoint | undefined>(
    (earliest, point) =>
      point.at <= now.at - DAY && (!earliest || point.at < earliest.at) ? point : earliest,
    undefined,
  )
  if (!base) return undefined
  const gained = total(now.level, now.exp) - total(base.level, base.exp)
  if (gained <= 0) return undefined
  const perDay = gained / ((now.at - base.at) / DAY)
  return Math.max(1, Math.ceil(progress.left / perDay))
}
