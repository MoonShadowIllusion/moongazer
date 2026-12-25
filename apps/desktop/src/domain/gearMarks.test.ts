// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { EMPTY_GEAR, parseGear } from "./gear"
import { markOf, toggleMark, withoutDropped } from "./gearMarks"
import type { CharacterSeeds, Seed } from "./gearSeeds"
import type { Artifact } from "./good"

const piece = (guid?: string, more: Partial<Artifact> = {}): Artifact => ({
  setKey: "GladiatorsFinale",
  slotKey: "flower",
  level: 0,
  rarity: 5,
  mainStatKey: "hp",
  location: "",
  lock: false,
  substats: [],
  unactivatedSubstats: [],
  astralMark: false,
  elixirCrafted: false,
  ...(guid !== undefined && { guid }),
  ...more,
})

describe("toggleMark", () => {
  const [old, fresh] = [piece("9"), piece("10")]

  it("marks a piece, marks it otherwise, and takes the mark off again", () => {
    const kept = toggleMark({}, [old, fresh], old, "keep")
    expect(kept).toEqual({ 9: "keep" })
    expect(markOf(kept, old)).toBe("keep")
    const dropped = toggleMark(kept, [old, fresh], old, "drop")
    expect(dropped).toEqual({ 9: "drop" })
    expect(toggleMark(dropped, [old, fresh], old, "drop")).toEqual({})
  })

  it("lets go of marks of pieces that are gone, but not of those that came later", () => {
    const marks = { 8: "keep", 9: "drop", 11: "keep" } as const
    expect(toggleMark(marks, [old, fresh], fresh, "keep")).toEqual({
      9: "drop",
      10: "keep",
      11: "keep",
    })
  })

  it("leaves pieces without an id alone", () => {
    expect(toggleMark({}, [piece()], piece(), "drop")).toEqual({})
    expect(markOf({}, piece())).toBeUndefined()
  })
})

describe("saved marks", () => {
  it("come back as they were, without what is no mark", () => {
    expect(parseGear({ marks: { 9: "keep", 10: "drop", 11: "other", x: "keep" } }).marks).toEqual({
      9: "keep",
      10: "drop",
    })
    expect(parseGear({ marks: "keep" }).marks).toEqual(EMPTY_GEAR.marks)
  })
})

describe("withoutDropped", () => {
  const seed = (guid: string, more: Partial<Seed> = {}): Seed => ({
    artifact: piece(guid),
    chance: 0.5,
    ...more,
  })
  const found = (...seeds: Seed[]): CharacterSeeds => ({
    by: "any",
    kind: "damage",
    five: [],
    slots: [{ slot: "flower", current: piece("1", { level: 20 }), seeds }],
  })
  const together = { by: 3 }

  it("takes the pieces to let go out", () => {
    const all = found(seed("2"), seed("3", { together }))
    expect(withoutDropped(all, { 2: "drop" })).toEqual(found(seed("3", { together })))
    expect(withoutDropped(all, { 1: "drop", 2: "keep" })).toBe(all)
  })

  it("no longer has the rest of a set that does more only together", () => {
    const all = found(seed("2", { together }), seed("3", { together }))
    expect(withoutDropped(all, { 2: "drop" })).toEqual(found(seed("3")))
  })
})
