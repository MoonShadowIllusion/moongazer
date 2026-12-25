// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { afterEach, describe, expect, it } from "vitest"
import { builds as data } from "./gameBuilds"
import {
  BUNDLED_PRESETS,
  buildNeed,
  buildsOf,
  EMPTY_GEAR,
  goalOf,
  type Limits,
  NO_NEED,
  type Preset,
  parseGear,
  piecesOf,
  presetBuilds,
  presetRole,
  rangesOf,
  setPresets,
  TIER_COUNT,
  wearsSets,
  weightsOf,
  wornNeed,
  wornWay,
} from "./gear"
import { type Artifact, SLOTS, type SlotKey } from "./good"

/** A piece whose crit rate is its score. */
function piece(setKey: string, slotKey: SlotKey, score: number, mainStatKey = "atk_"): Artifact {
  return {
    setKey,
    slotKey,
    level: 20,
    rarity: 5,
    mainStatKey,
    location: "",
    lock: false,
    substats: [{ key: "critRate_", value: score }],
    unactivatedSubstats: [],
    astralMark: false,
    elixirCrafted: false,
  }
}

const full = (setKey: string, score: number) => SLOTS.map(slot => piece(setKey, slot, score))

describe("wornNeed", () => {
  it("keeps four pieces of a set, or two", () => {
    const worn = [...full("A", 1).slice(0, 4), piece("B", "circlet", 1)]
    expect(wornNeed(worn).ways).toEqual([[{ key: "A", count: 4 }]])
    const mixed = [...full("A", 1).slice(0, 2), ...full("B", 1).slice(2, 5)]
    expect(wornNeed(mixed).ways).toEqual([
      [
        { key: "A", count: 2 },
        { key: "B", count: 2 },
      ],
    ])
  })
})

describe("builds", () => {
  const mains = { sands: ["atk_"], goblet: [], circlet: [] }

  it("has default builds of four pieces for a character, and none for an unknown key", () => {
    const presets = presetBuilds("HuTao")
    expect(presets.length).toBeGreaterThan(0)
    expect(new Set(presets.map(preset => preset.id)).size).toBe(presets.length)
    expect(presets[0] && buildNeed(presets[0]).ways).toEqual([
      [{ key: presets[0]?.sets[0], count: 4 }],
    ])
    expect(presetBuilds("toString")).toEqual([])
  })

  it("lets the player's list take the presets' place, even when empty", () => {
    const own = [{ id: "mine", name: "Mine", sets: [], mains }]
    expect(buildsOf(EMPTY_GEAR, "HuTao")).toEqual(presetBuilds("HuTao"))
    expect(buildsOf({ ...EMPTY_GEAR, builds: { HuTao: own } }, "HuTao")).toBe(own)
    expect(buildsOf({ ...EMPTY_GEAR, builds: { HuTao: [] } }, "HuTao")).toEqual([])
  })

  const ways = (sets: string[], pieces?: 4 | 2) =>
    buildNeed({ id: "x", name: "", sets, pieces, mains }).ways.map(way =>
      way.map(({ key, count }) => `${count}${key}`).join("+"),
    )

  it("asks for four of one set, two and two of two, or nothing, where a build does not say", () => {
    expect(buildNeed({ id: "x", name: "", sets: [], mains })).toEqual({ ways: [[]], mains })
    expect(ways([])).toEqual([""])
    expect(ways(["A"])).toEqual(["4A"])
    expect(ways(["A", "A"])).toEqual(["4A"])
    expect(ways(["A", "B"])).toEqual(["2A+2B"])
  })

  it("asks for four of any one set, or two and two of any two, in the order of their keys", () => {
    expect(ways(["C", "A", "B"], 4)).toEqual(["4A", "4B", "4C"])
    expect(ways(["B", "A"], 4)).toEqual(["4A", "4B"])
    expect(ways(["C", "A", "B"], 2)).toEqual(["2A+2B", "2A+2C", "2B+2C"])
    expect(ways(["B", "A", "D", "C"], 2)).toHaveLength(6)
    // The order they were picked in changes nothing, nor does one picked twice.
    expect(ways(["B", "C", "A", "B"], 2)).toEqual(ways(["A", "B", "C"], 2))
    // Two pieces of the only set to pick them from, and any others.
    expect(ways(["A"], 2)).toEqual(["2A"])
    expect(ways([], 2)).toEqual([""])
  })

  it("is met by pieces worn in any one of its ways", () => {
    const need = buildNeed({ id: "x", name: "", sets: ["A", "B", "C"], pieces: 2, mains })
    const worn = [...full("C", 1).slice(0, 2), ...full("B", 1).slice(2, 5)]
    expect(wearsSets(worn, need)).toBe(true)
    expect(wornWay(worn, need)).toEqual([
      { key: "B", count: 2 },
      { key: "C", count: 2 },
    ])
    const four = [...full("A", 1).slice(0, 4), piece("B", "circlet", 1)]
    expect(wearsSets(four, need)).toBe(false)
    expect(wornWay(four, need)).toBeUndefined()
    const any = buildNeed({ id: "x", name: "", sets: ["A", "D"], pieces: 4, mains })
    expect(wornWay(four, any)).toEqual([{ key: "A", count: 4 }])
    expect(wearsSets(worn, any)).toBe(false)
    expect(wearsSets([], NO_NEED)).toBe(true)
  })
})

describe("goalOf", () => {
  const citlali = { key: "Citlali", constellation: 0 }
  const NONE = { sands: [], goblet: [], circlet: [] }
  const melt = {
    id: "mg-Citlali-ScrollOfTheHeroOfCinderCity-damage",
    name: "",
    sets: ["ScrollOfTheHeroOfCinderCity"],
    mains: NONE,
  }

  it("follows the default build it was made from, or the first with the same set", () => {
    const own = goalOf(citlali, melt)
    expect(own).toMatchObject({ purpose: "damage", erFloor: 130, fallback: own.entry })
    expect(goalOf(citlali, { ...melt, id: "mine" })).toMatchObject({
      purpose: "support",
      entry: "weights",
      erFloor: 150,
    })
    // Another set is another way to play: nothing is known of it.
    expect(goalOf(citlali, { ...melt, sets: ["Berserker"] })).toEqual({})
    expect(goalOf(citlali, undefined)).toEqual({})
  })

  it("lets the player's choices take the defaults' place", () => {
    const goal = (limits: Limits) => goalOf(citlali, { ...melt, limits })
    expect(goalOf(citlali, { ...melt, entry: "x" }).entry).toBe("x")
    // A range of another stat, or the most Energy Recharge, leaves the default's least of it.
    const limits = { critRate_: { max: 70 }, enerRech_: { max: 220 } }
    expect(goal(limits)).toMatchObject({ limits, erFloor: 130 })
    expect(rangesOf(goal(limits))).toEqual({
      critRate_: { max: 70 },
      enerRech_: { min: 130, max: 220 },
    })
    // One entered, none, or a most below it takes its place.
    for (const enerRech_ of [{ min: 120 }, { min: null }, { max: 110 }]) {
      expect(goal({ enerRech_ }).erFloor).toBeUndefined()
      expect(rangesOf(goal({ enerRech_ }))).toEqual({ enerRech_ })
    }
  })

  it("asks for the Energy Recharge the constellation needs", () => {
    const floor = (key: string, constellation: number, limits?: Limits) => {
      const [build] = presetBuilds(key)
      const goal = goalOf({ key, constellation }, build && { ...build, limits })
      return [goal.erFloor, goal.floorFrom]
    }
    const first = (key: string) => {
      const presets: Record<string, Preset[]> = data.gearPresets
      const preset = presets[key]?.[0]
      const [step] = preset?.erFloorAt ?? []
      if (!preset || !step) throw new Error(`nothing for ${key}`)
      return { usual: preset.erFloor, step }
    }
    const { usual, step } = first("Furina")
    const from = step.constellation
    expect(step.erFloor).toBeLessThan(usual ?? 0)
    expect(floor("Furina", from - 1)).toEqual([usual, undefined])
    expect(floor("Furina", from)).toEqual([step.erFloor, from])
    expect(floor("Furina", 6)).toEqual([step.erFloor, from])
    // One without an amount asks for none from there on.
    const durin = first("Durin")
    expect(durin.step.erFloor).toBeUndefined()
    expect(floor("Durin", durin.step.constellation - 1)[0]).toBe(durin.usual)
    expect(floor("Durin", durin.step.constellation)).toEqual([undefined, undefined])
    // The player's own takes its place at any constellation.
    expect(floor("Furina", from, { enerRech_: { min: 200 } })).toEqual([undefined, undefined])
  })

  it("tells two default builds with one set apart", () => {
    const roles = presetBuilds("Citlali").map(presetRole)
    expect(roles.filter(Boolean).sort()).toEqual(["damage", "support"])
    expect(presetRole({ ...melt, sets: ["Berserker"] })).toBeUndefined()
    // With another set to pick from, or worn another way, it is no longer that build.
    expect(presetRole({ ...melt, sets: [...melt.sets, "Berserker"], pieces: 4 })).toBeUndefined()
    expect(presetRole({ ...melt, pieces: 2 })).toBeUndefined()
  })
})

describe("builds and default builds with sets to pick from", () => {
  afterEach(() => setPresets(BUNDLED_PRESETS))

  const NONE = { sands: [], goblet: [], circlet: [] }
  const hero = { key: "HuTao", constellation: 0 }
  const preset = (id: string, more: Partial<Preset>): Preset => ({
    id,
    set: "Mixed",
    mains: NONE,
    weights: {},
    ...more,
  })
  const given = (...list: Preset[]) =>
    setPresets({ version: "test", updatedAt: "2026-12-24T00:00:00Z", byCharacter: { HuTao: list } })
  const build = (sets: string[], pieces?: 4 | 2, id = "mine") => ({
    id,
    name: "",
    sets,
    pieces,
    mains: NONE,
  })

  it("makes builds of default ones, with their sets and how they are worn", () => {
    given(
      preset("four", { set: "A" }),
      preset("two", { sets: ["B", "C", "D"], pieces: 2 }),
      preset("in-place", { set: "A", sets: ["A", "E"], pieces: 2 }),
      preset("any", { sets: ["A", "B"], pieces: 4 }),
    )
    expect(presetBuilds("HuTao").map(({ id, sets, pieces }) => [id, sets, pieces])).toEqual([
      ["four", ["A"], 4],
      ["two", ["B", "C", "D"], 2],
      ["in-place", ["A", "E"], 2],
      ["any", ["A", "B"], 4],
    ])
  })

  it("follows the default build that has one of the build's sets", () => {
    given(
      preset("four", { set: "A", entry: "four", erFloor: 120, tags: ["damage"] }),
      preset("two", { sets: ["B", "C"], pieces: 2, entry: "two", erFloor: 180, tags: ["support"] }),
    )
    const entry = (sets: string[], pieces?: 4 | 2, id?: string) =>
      goalOf(hero, build(sets, pieces, id)).entry
    // A build of two and two the player made follows the default it shares a set with.
    expect(goalOf(hero, build(["A", "Z"], 2))).toMatchObject({
      entry: "four",
      erFloor: 120,
      purpose: "damage",
    })
    expect(goalOf(hero, build(["Z", "C"], 2))).toMatchObject({ entry: "two", purpose: "support" })
    expect(entry(["B"], 4)).toBe("two")
    // None of its sets is a default's: nothing is known of it.
    expect(goalOf(hero, build(["Y", "Z"], 2))).toEqual({})
    expect(goalOf(hero, build([]))).toEqual({})
  })

  it("follows the one it was made from first, then one worn the same way", () => {
    given(
      preset("two", { sets: ["A", "B"], pieces: 2, entry: "two" }),
      preset("four", { set: "A", entry: "four" }),
      preset("other", { set: "A", entry: "other" }),
    )
    const entry = (sets: string[], pieces?: 4 | 2, id?: string) =>
      goalOf(hero, build(sets, pieces, id)).entry
    expect(entry(["A"], 4, "other")).toBe("other")
    expect(entry(["A"], 4)).toBe("four")
    expect(entry(["A", "C"], 2)).toBe("two")
    expect(entry(["A", "C"], 2, "four")).toBe("four")
    // The one it was made from has none of its sets any more.
    expect(entry(["B", "C"], 4, "four")).toBe("two")
  })
})

describe("parseGear", () => {
  it("keeps what a build goes by, and drops what cannot be", () => {
    const build = (more: object) => ({ id: "a", name: "", sets: [], mains: {}, ...more })
    const read = (more: object) => parseGear({ builds: { HuTao: [build(more)] } }).builds.HuTao?.[0]
    const plain = { id: "a", name: "", sets: [], mains: { sands: [], goblet: [], circlet: [] } }
    // Builds saved before there was a choice follow the defaults.
    expect(read({})).toEqual(plain)
    const chosen = {
      entry: "x",
      limits: { critRate_: { max: 80 }, enerRech_: { min: null }, hp: { min: 20000, max: 30000 } },
    }
    expect(read(chosen)).toEqual({ ...plain, ...chosen })
    expect(read({ entry: 5, limits: "none" })).toEqual(plain)
    const broken = {
      critRate_: { min: 101, max: 70 },
      eleMas: { min: "200" },
      hp: 5,
      luck: { min: 1 },
      def: { min: 900, max: 800 },
    }
    expect(read({ entry: "", limits: broken })?.limits).toEqual({
      critRate_: { max: 70 },
      eleMas: {},
    })
  })

  it("reads what was saved", () => {
    const saved = {
      version: 1,
      builds: {
        HuTao: [{ id: "a", name: "Burst", sets: ["A", "B"], mains: { sands: ["hp_"] } }],
      },
      picked: { HuTao: "a" },
      weights: { HuTao: { hp: 80, cpct: 100 } },
      tiers: [["HuTao"], [], ["Furina"]],
      kept: ["Furina"],
    }
    const gear = parseGear(saved)
    expect(gear.builds.HuTao).toEqual([
      {
        id: "a",
        name: "Burst",
        sets: ["A", "B"],
        pieces: 2,
        mains: { sands: ["hp_"], goblet: [], circlet: [] },
      },
    ])
    expect(gear.picked).toEqual({ HuTao: "a" })
    expect(weightsOf(gear, "HuTao")).toEqual({ hp: 80, cpct: 100 })
    expect(weightsOf(gear, "Furina")).toBeUndefined()
    expect(gear.tiers).toEqual([["HuTao"], [], ["Furina"]])
    expect(gear.kept).toEqual(["Furina"])
  })

  it("drops what is malformed and keeps the rest", () => {
    const gear = parseGear({
      builds: {
        HuTao: [{ name: "no id" }, { id: "b", sets: ["A", 3, "B", "C"], mains: "none" }],
        Furina: "not a list",
      },
      picked: { HuTao: 7 },
      weights: { HuTao: { hp: 250, cpct: -5, atk: "9", nonsense: 50 }, Furina: 3 },
      // A character named twice stays in the first tier that names it.
      tiers: [["HuTao", 4], "not a list", ["HuTao", "Furina"]],
      kept: null,
    })
    expect(gear.builds).toEqual({
      HuTao: [
        {
          id: "b",
          name: "",
          sets: ["A", "B"],
          pieces: 2,
          mains: { sands: [], goblet: [], circlet: [] },
        },
      ],
    })
    expect(gear.picked).toEqual({})
    expect(gear.weights).toEqual({ HuTao: { hp: 100 } })
    expect(gear.tiers).toEqual([["HuTao"], [], ["Furina"]])
    expect(parseGear({ tiers: Array.from({ length: 9 }, () => []) }).tiers).toHaveLength(TIER_COUNT)
    expect(gear.kept).toEqual([])
    expect(parseGear(null)).toBe(EMPTY_GEAR)
    expect(parseGear([])).toBe(EMPTY_GEAR)
  })

  it("reads how a build's sets are worn, by their number where it was saved without", () => {
    const read = (sets: unknown, pieces?: unknown) => {
      const [build] =
        parseGear({ builds: { HuTao: [{ id: "a", sets, pieces }] } }).builds.HuTao ?? []
      return build && [build.sets, build.pieces, piecesOf(build)]
    }
    // Saved before sets could be many: one set is four pieces, two are two and two.
    expect(read(["A"])).toEqual([["A"], 4, 4])
    expect(read(["A", "B"])).toEqual([["A", "B"], 2, 2])
    expect(read(["A", "A"])).toEqual([["A"], 4, 4])
    expect(read(["A", "B", "C"])).toEqual([["A", "B"], 2, 2])
    expect(read([])).toEqual([[], undefined, 4])
    // Saved with it: as many sets as were picked, each once.
    expect(read(["A", "B", "C"], 4)).toEqual([["A", "B", "C"], 4, 4])
    expect(read(["A", "B", "C", "A"], 2)).toEqual([["A", "B", "C"], 2, 2])
    expect(read(["A", "B"], 4)).toEqual([["A", "B"], 4, 4])
    expect(read(["A"], 2)).toEqual([["A"], 2, 2])
    expect(read([], 2)).toEqual([[], undefined, 4])
    // Anything else it says is as if it said nothing.
    expect(read(["A", "B", "C"], 3)).toEqual([["A", "B"], 2, 2])
    expect(read(["A"], "2")).toEqual([["A"], 4, 4])
  })

  it("reads the parties, without what is malformed", () => {
    const melt = { id: "a", name: "Melt", members: ["HuTao", "Furina"], main: "HuTao" }
    const read = (parties: unknown) => parseGear({ parties }).parties
    expect(read([{ ...melt, builds: { HuTao: "any" } }])).toEqual([
      { ...melt, builds: { HuTao: "any" } },
    ])
    expect(read(undefined)).toEqual([])
    expect(
      read([
        "broken",
        { ...melt, id: 5 },
        { id: "empty", members: [] },
        { id: "b", members: ["TravelerGeo", 3, "TravelerAnemo", "A", "B", "C", "D"], main: "D" },
        // The first of two with an id is it.
        { ...melt, id: "b" },
        { id: "c", name: 7, members: ["HuTao"], main: "Furina", builds: { HuTao: 4, Furina: "x" } },
      ]),
    ).toEqual([
      { id: "b", name: "", members: ["TravelerGeo", "A", "B", "C"], builds: {} },
      { id: "c", name: "", members: ["HuTao"], builds: { Furina: "x" } },
    ])
  })
})
