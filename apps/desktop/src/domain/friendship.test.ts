// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { daysToMaxFriendship, friendshipProgress } from "@/domain/friendship"
import { planner } from "@/domain/gameData"

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 20, 12 - 8)
const NEED = planner.friendshipExp
const TO_MAX = NEED.reduce((sum, need) => sum + need, 0)

describe("friendshipProgress", () => {
  it("has the nine steps from level 1 to 10", () => {
    expect(NEED).toHaveLength(9)
    expect(NEED.every(need => need > 0)).toBe(true)
  })

  it("floors the percent into the level and counts the EXP left to 10", () => {
    const need = NEED[7] ?? 0
    const into = Math.floor(need * 0.625)
    expect(friendshipProgress(8, into)).toEqual({
      percent: 62,
      left: (NEED[7] ?? 0) - into + (NEED[8] ?? 0),
    })
    expect(friendshipProgress(1, 0)).toEqual({ percent: 0, left: TO_MAX })
    expect(friendshipProgress(9, (NEED[8] ?? 0) - 1)?.percent).toBe(99)
  })

  it("has none at 10", () => {
    expect(friendshipProgress(10, 0)).toBeUndefined()
  })
})

describe("daysToMaxFriendship", () => {
  const now = { at: NOW, level: 9, exp: 0 }

  it("divides the EXP left by the pace since the earliest point a day or more back", () => {
    // 10 days back, one level lower at the same EXP: 8's EXP over 10 days.
    const base = { at: NOW - 10 * DAY, level: 8, exp: 0 }
    const later = { at: NOW - 5 * DAY, level: 8, exp: 100 }
    const perDay = (NEED[7] ?? 0) / 10
    expect(daysToMaxFriendship(now, [later, base])).toBe(Math.ceil((NEED[8] ?? 0) / perDay))
  })

  it("is undefined without a point a day back", () => {
    const recent = { at: NOW - DAY + 1, level: 8, exp: 0 }
    expect(daysToMaxFriendship(now, [recent])).toBeUndefined()
    expect(daysToMaxFriendship(now, [])).toBeUndefined()
  })

  it("is undefined when no EXP was gained", () => {
    expect(daysToMaxFriendship(now, [{ ...now, at: NOW - 3 * DAY }])).toBeUndefined()
  })

  it("is at least a day, and none at 10", () => {
    const close = { at: NOW, level: 9, exp: (NEED[8] ?? 0) - 1 }
    expect(daysToMaxFriendship(close, [{ at: NOW - 2 * DAY, level: 1, exp: 0 }])).toBe(1)
    const max = { at: NOW, level: 10, exp: 0 }
    expect(daysToMaxFriendship(max, [{ at: NOW - 2 * DAY, level: 1, exp: 0 }])).toBeUndefined()
  })
})
