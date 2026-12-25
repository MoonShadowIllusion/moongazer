// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import type { CharacterSeeds, Seed } from "./gearSeeds"
import {
  type Facts,
  hopesOf,
  idsOf,
  isInGroup,
  lockChange,
  openedOf,
  reachOf,
  TIDY_GROUPS,
  verdictOf,
} from "./gearTidy"
import type { Artifact, Character } from "./good"

const piece = (more: Partial<Artifact> = {}): Artifact => ({
  setKey: "GladiatorsFinale",
  slotKey: "circlet",
  level: 20,
  rarity: 5,
  mainStatKey: "critRate_",
  location: "",
  lock: false,
  substats: [],
  unactivatedSubstats: [],
  astralMark: false,
  elixirCrafted: false,
  ...more,
})
const LEAST = { grade: "SSS", chance: 0.1 }
const judge = (artifact: Artifact, more: Partial<Facts> = {}) =>
  verdictOf({ artifact, value: 0, ...more }, LEAST)
const hope = { by: "HuTao", chance: 0.4, together: false }

it("keeps a piece open once a mark takes it out of the list", () => {
  const [a, b, c] = [{ id: "1" }, { id: "2" }, { id: "3" }]
  const rows = [a, b, c]
  expect(openedOf(rows, rows, undefined, "lock")).toBe(a)
  const picked = { id: "1", listed: "lock" }
  expect(openedOf(rows, [b, c], picked, "lock")).toBe(a)
  // Another group shows its own first, but for a piece that is there too.
  expect(openedOf(rows, [b, c], picked, "unlock")).toBe(b)
  expect(openedOf(rows, [b, a], picked, "all")).toBe(a)
  // Gone from the account, as after an import.
  expect(openedOf([b, c], [b, c], picked, "lock")).toBe(b)
})

describe("verdictOf", () => {
  it("gives the first reason that holds", () => {
    // Every reason at once, then without the first of them each time.
    const facts: Facts = {
      artifact: piece({ location: "Diluc", astralMark: true, elixirCrafted: true }),
      mark: "keep",
      used: ["Furina"],
      hope,
      value: 50,
      by: "HuTao",
    }
    const { artifact } = facts
    const kinds = [
      facts,
      { ...facts, mark: undefined },
      { ...facts, mark: undefined, artifact: { ...artifact, location: "" } },
      { ...facts, mark: undefined, artifact: piece({ elixirCrafted: true }) },
      { ...facts, mark: undefined, artifact: piece() },
      { ...facts, mark: undefined, artifact: piece(), used: [] },
      { ...facts, mark: undefined, artifact: piece(), used: [], hope: undefined },
    ].map(each => verdictOf(each, LEAST))
    expect(kinds.every(({ keep }) => keep)).toBe(true)
    expect(kinds.map(({ reason }) => reason.kind)).toEqual([
      "kept",
      "worn",
      "star",
      "elixir",
      "used",
      "seed",
      "grade",
    ])
  })

  it("lets go of a piece marked so, whatever speaks for it", () => {
    const { keep, reason } = judge(piece({ elixirCrafted: true }), {
      mark: "drop",
      used: ["Furina"],
      hope,
      value: 60,
    })
    expect([keep, reason.kind]).toEqual([false, "dropped"])
  })

  it("goes by the grade at the highest level", () => {
    expect(judge(piece(), { value: 42, by: "HuTao" })).toEqual({
      keep: true,
      reason: { kind: "grade", grade: "SSS", by: "HuTao" },
    })
    expect(judge(piece(), { value: 41.9 }).keep).toBe(false)
  })

  it("goes by the chance to reach the grade below it", () => {
    const low = piece({ level: 0 })
    expect(judge(low, { value: 60, reach: { by: "HuTao", chance: 0.1 } })).toEqual({
      keep: true,
      reason: { kind: "reach", chance: 0.1, by: "HuTao" },
    })
    expect(judge(low, { value: 60, reach: { by: "HuTao", chance: 0.09 } }).keep).toBe(false)
    expect(judge(low, { value: 60, by: "Diluc" })).toEqual({
      keep: false,
      reason: { kind: "reach", chance: 0, by: "Diluc" },
    })
  })
})

describe("groups", () => {
  const groupsOf = (artifact: Artifact, facts: Partial<Facts> = {}) => {
    const judged = { ...judge(artifact, facts), artifact, mark: facts.mark }
    return TIDY_GROUPS.filter(group => isInGroup(group, judged))
  }

  it("lists each piece by whether it is kept and locked", () => {
    expect(groupsOf(piece(), { value: 50 })).toEqual(["lock", "all"])
    expect(groupsOf(piece({ lock: true }), { value: 50 })).toEqual(["all"])
    expect(groupsOf(piece({ lock: true }))).toEqual(["unlock", "all"])
    expect(groupsOf(piece())).toEqual(["feed", "all"])
  })

  it("has the pieces marked to let go in a group of their own too", () => {
    const drop = { mark: "drop", value: 50 } as const
    expect(groupsOf(piece(), drop)).toEqual(["drop", "feed", "all"])
    expect(groupsOf(piece({ lock: true }), drop)).toEqual(["unlock", "drop", "all"])
  })

  it("never unlocks or feeds an equipped piece, nor unlocks a starred one", () => {
    const drop = { mark: "drop" } as const
    expect(groupsOf(piece({ lock: true, location: "HuTao" }), drop)).toEqual(["drop", "all"])
    expect(groupsOf(piece({ location: "HuTao" }), drop)).toEqual(["drop", "all"])
    expect(groupsOf(piece({ lock: true, astralMark: true }), drop)).toEqual(["drop", "all"])
  })

  it("changes no lock that is as it should be", () => {
    const at = (lock: boolean, keep: boolean) =>
      lockChange({ artifact: piece({ lock }), keep, reason: { kind: "star" } })
    expect([at(false, true), at(true, true), at(true, false), at(false, false)]).toEqual([
      "lock",
      undefined,
      "unlock",
      undefined,
    ])
  })
})

describe("hopesOf", () => {
  const [first, second] = [piece({ level: 0 }), piece({ level: 0 })]
  const found = (character: string, ...seeds: Seed[]): CharacterSeeds & { character: string } => ({
    character,
    by: "any",
    kind: "damage",
    five: [],
    slots: [{ slot: "circlet", current: piece(), seeds }],
  })

  it("has each piece go to the character it has the best chance for", () => {
    const hopes = hopesOf(
      [
        found("HuTao", { artifact: first, chance: 0.2 }, { artifact: second, chance: 0.05 }),
        found("Diluc", { artifact: first, chance: 0.3 }),
      ],
      0.1,
    )
    expect([...hopes]).toEqual([[first, { by: "Diluc", chance: 0.3, together: false }]])
  })

  it("counts a piece that does more only with others", () => {
    const seed = { artifact: first, chance: 0, together: { by: 4 } }
    expect(hopesOf([found("HuTao", seed)], 0.1).get(first)).toEqual({
      by: "HuTao",
      chance: 0,
      together: true,
    })
  })
})

describe("reachOf", () => {
  const talent = { auto: 1, skill: 1, burst: 1 }
  const hero = (key: string): Character => ({
    key,
    level: 90,
    ascension: 6,
    constellation: 0,
    talent,
  })
  const good = piece({
    level: 0,
    substats: [
      { key: "critDMG_", value: 7.8 },
      { key: "hp_", value: 5.8 },
      { key: "eleMas", value: 23 },
    ],
  })
  const artifacts = [good, piece(), piece({ level: 0, rarity: 4 }), piece({ level: 0 })]
  const account = { characters: ["HuTao", "Diluc"].map(hero), weapons: [], artifacts }
  const chances = (characters: string[], grade: string) =>
    new Map(reachOf(account, {}, characters, grade))

  it("has a chance only for 5-star pieces below their highest level", () => {
    const found = chances(["HuTao"], "S")
    expect(found.get(0)).toMatchObject({ by: "HuTao" })
    expect(found.has(1)).toBe(false)
    expect(found.has(2)).toBe(false)
  })

  it("falls with a higher grade, and counts only the characters asked for", () => {
    const at = (grade: string) => chances(["HuTao"], grade).get(0)?.chance ?? 0
    expect(at("S")).toBeGreaterThan(at("SSS"))
    expect(at("SSS")).toBeGreaterThan(0)
    expect(chances(["Diluc"], "S").get(0)?.by ?? "Diluc").toBe("Diluc")
    expect(chances([], "S").size).toBe(0)
  })
})

describe("idsOf", () => {
  it("knows a piece by the game's id, else by its place", () => {
    const all = [piece({ guid: "7" }), piece()]
    const idOf = idsOf(all)
    expect(all.map(idOf)).toEqual(["7", "#1"])
    expect(idOf(piece())).toBeUndefined()
  })
})
