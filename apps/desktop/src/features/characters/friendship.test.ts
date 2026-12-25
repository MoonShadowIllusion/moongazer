// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { planner } from "@/domain/gameData"
import type { CharacterInfo } from "@/domain/good"
import { text } from "@/i18n"
import { type Friendship, friendshipsOf, friendshipTip, MOST_DAYS_SHOWN } from "./friendship"

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 20, 12 - 8)
const NEED = planner.friendshipExp

const info = new Map<string, CharacterInfo>([
  ["FakeMaxed", { friendship: 10, friendshipExp: 0 }],
  ["FakeGrowing", { friendship: 9, friendshipExp: 0 }],
  ["FakeOld", { friendship: 6 }],
  ["FakeJoinedOnly", { obtainedAt: 1 }],
])
const rows = [{ id: 1, takenAt: NOW - 10 * DAY, characters: { FakeGrowing: [8, 0] } }] satisfies {
  id: number
  takenAt: number
  characters: Record<string, [number, number]>
}[]

describe("friendshipsOf", () => {
  it("gives progress below 10 where the EXP is known, and the level alone otherwise", () => {
    const shown = friendshipsOf(info, NOW, { rows })
    expect(shown.get("FakeMaxed")).toEqual({ level: 10 })
    expect(shown.get("FakeOld")).toEqual({ level: 6 })
    expect(shown.has("FakeJoinedOnly")).toBe(false)
    expect(shown.get("FakeGrowing")?.progress?.percent).toBe(0)
  })

  it("estimates from the character's own older points", () => {
    const days = Math.ceil((NEED[8] ?? 0) / ((NEED[7] ?? 0) / 10))
    expect(friendshipsOf(info, NOW, { rows }).get("FakeGrowing")?.estimate).toEqual({ days })
    expect(friendshipsOf(info, NOW, { rows: [] }).get("FakeGrowing")?.estimate).toEqual({
      days: undefined,
    })
  })

  it("has no estimate yet while the history is read, and the error when it failed", () => {
    expect(friendshipsOf(info, NOW, undefined).get("FakeGrowing")?.estimate).toBeUndefined()
    expect(friendshipsOf(info, NOW, { error: "boom" }).get("FakeGrowing")?.estimate).toEqual({
      error: "boom",
    })
  })
})

describe("friendshipTip", () => {
  it("says the level alone at 10, the EXP left while reading, and the days once read", () => {
    const shown = friendshipsOf(info, NOW, { rows })
    expect(friendshipTip({ level: 10 })).toBe(text.characters.friendshipLevel(10))
    const growing = shown.get("FakeGrowing")
    if (!growing) throw new Error("no growing character")
    expect(friendshipTip({ ...growing, estimate: undefined })?.split("\n")).toHaveLength(2)
    expect(friendshipTip(growing)?.split("\n")).toHaveLength(3)
  })

  it("writes the days up to the cap and only 'more than a month' past it", () => {
    const at = (days: number): Friendship => ({
      level: 9,
      progress: { percent: 0, left: 1 },
      estimate: { days },
    })
    const second = (days: number) => friendshipTip(at(days))?.split("\n")[2]
    expect(second(MOST_DAYS_SHOWN)).toBe(text.characters.friendshipDays(10, MOST_DAYS_SHOWN))
    expect(second(MOST_DAYS_SHOWN + 1)).toBe(text.characters.friendshipOverMonth(10))
  })
})
