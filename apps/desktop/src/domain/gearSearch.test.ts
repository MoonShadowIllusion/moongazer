// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { battleOf } from "./damage"
import {
  ANY,
  BUNDLED_PRESETS,
  BY_WEIGHTS,
  buildNeed,
  CURRENT,
  type GearBuild,
  type GearGoal,
  type GearNeed,
  goalOf,
  NO_NEED,
  type Preset,
  presetBuilds,
  setPresets,
  wornWay,
} from "./gear"
import {
  better,
  type Judge,
  judgeOf,
  LENGTH,
  plus,
  type Rate,
  readPieces,
  type Sets,
  type Sum,
  setsOf,
} from "./gearJudge"
import { bestGear, type Geared, gearFor, goalBuild, type Scale, suggestGear } from "./gearSearch"
import { type Artifact, type Character, SLOTS, type SlotKey, type Substat } from "./good"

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

/** Judges by the pieces' CRIT Rate alone. */
const judge: Scale = {
  sumOf: artifact => {
    const sum = new Float64Array(LENGTH)
    sum[0] = artifact.substats[0]?.value ?? 0
    return sum
  },
  start: () => new Float64Array(LENGTH),
  value: sum => sum[0] ?? 0,
  ranged: false,
  short: () => 0,
  under: () => 0,
  over: () => 0,
  floors: [],
  caps: [],
}
const full = (setKey: string, score: number) => SLOTS.map(slot => piece(setKey, slot, score))
const total = (picks: readonly Artifact[] | undefined) =>
  picks?.reduce((sum, { substats }) => sum + (substats[0]?.value ?? 0), 0)

describe("bestGear", () => {
  it("takes the best piece of each slot when no set is needed", () => {
    const picks = bestGear(
      judge,
      [...full("A", 10), ...full("B", 20), piece("C", "sands", 30)],
      NO_NEED,
    )
    expect(picks?.map(pick => pick.setKey)).toEqual(["B", "B", "C", "B", "B"])
    expect(total(picks)).toBe(110)
  })

  it("gives the off piece to the slot that gains the most from it", () => {
    const pieces = [...full("A", 10), piece("B", "flower", 12), piece("B", "goblet", 25)]
    const picks = bestGear(judge, pieces, { ways: [[{ key: "A", count: 4 }]], mains: {} })
    expect(picks?.map(pick => pick.setKey)).toEqual(["A", "A", "A", "B", "A"])
    expect(total(picks)).toBe(65)
  })

  it("keeps two sets of two", () => {
    const pieces = [...full("A", 10), ...full("B", 9), ...full("C", 30)]
    const need = {
      ways: [
        [
          { key: "A", count: 2 },
          { key: "B", count: 2 },
        ],
      ],
      mains: {},
    }
    const picks = bestGear(judge, pieces, need)
    expect(picks?.map(pick => pick.setKey).sort()).toEqual(["A", "A", "B", "B", "C"])
    expect(total(picks)).toBe(68)
  })

  it("has no answer when the set has too few pieces", () => {
    const pieces = [...full("A", 10).slice(0, 3), ...full("B", 20)]
    expect(bestGear(judge, pieces, { ways: [[{ key: "A", count: 4 }]], mains: {} })).toBeUndefined()
  })

  it("keeps to the main stats a slot may have", () => {
    const pieces = [
      ...full("A", 10),
      piece("A", "sands", 50, "def_"),
      piece("A", "sands", 5, "enerRech_"),
    ]
    const picks = bestGear(judge, pieces, { ways: [[]], mains: { sands: ["enerRech_"] } })
    expect(picks?.[2]?.mainStatKey).toBe("enerRech_")
    expect(total(picks)).toBe(45)
  })

  it("takes another main stat for a slot with none of those asked for", () => {
    const pieces = [...full("A", 10), piece("A", "goblet", 30, "hp_")]
    const picks = bestGear(judge, pieces, { ways: [[]], mains: { goblet: ["pyro_dmg_"] } })
    expect(picks).toHaveLength(5)
    expect(picks?.[3]?.substats[0]?.value).toBe(30)
  })

  it("lets a held piece stay whatever its main stat", () => {
    const held = piece("A", "sands", 50, "def_")
    const pieces = [...full("A", 10), held, piece("A", "sands", 5, "enerRech_")]
    const need = { ways: [[]], mains: { sands: ["enerRech_"] } }
    expect(bestGear(judge, pieces, need, [held])?.[2]).toBe(held)
    expect(bestGear(judge, pieces, need)?.[2]?.mainStatKey).toBe("enerRech_")
  })

  it("leaves a slot with no piece empty and keeps the first of equal pieces", () => {
    const first = piece("A", "flower", 10)
    const picks = bestGear(judge, [first, piece("B", "flower", 10)], NO_NEED)
    expect(picks).toHaveLength(1)
    expect(picks?.[0]).toBe(first)
  })

  const picking = (sets: string[], pieces: 4 | 2) =>
    buildNeed({ id: "x", name: "", sets, pieces, mains: { sands: [], goblet: [], circlet: [] } })

  it("wears four of whichever of the sets does best", () => {
    // C would do best, with too few pieces for four; D does better still, and is not one of them.
    const pieces = [
      ...full("A", 10),
      ...full("B", 12),
      ...full("C", 30).slice(0, 3),
      ...full("D", 40),
    ]
    const need = picking(["C", "B", "A"], 4)
    const picks = bestGear(judge, pieces, need)
    expect(picks?.map(pick => pick.setKey).sort()).toEqual(["B", "B", "B", "B", "D"])
    expect(total(picks)).toBe(88)
    expect(wornWay(picks ?? [], need)).toEqual([{ key: "B", count: 4 }])
    // In whatever order they were picked.
    expect(bestGear(judge, pieces, picking(["A", "B", "C"], 4))).toEqual(picks)
    expect(bestGear(judge, pieces, picking(["C", "E"], 4))).toBeUndefined()
  })

  it("wears two and two of whichever two of the sets do best", () => {
    const pieces = [...full("A", 10), ...full("B", 9), ...full("C", 8), ...full("D", 30)]
    const need = picking(["C", "A", "B"], 2)
    const picks = bestGear(judge, pieces, need)
    expect(picks?.map(pick => pick.setKey).sort()).toEqual(["A", "A", "B", "B", "D"])
    expect(total(picks)).toBe(68)
    expect(wornWay(picks ?? [], need)).toEqual([
      { key: "A", count: 2 },
      { key: "B", count: 2 },
    ])
    expect(bestGear(judge, pieces, picking(["B", "C", "A"], 2))).toEqual(picks)
    // Two of one set are not two and two: they have to be of two of them.
    const one = [...full("A", 10), ...full("D", 30)]
    expect(bestGear(judge, one, need)).toBeUndefined()
    // With one set to pick from, two of it and the best of any others.
    const alone = bestGear(judge, pieces, picking(["C"], 2))
    expect(alone?.map(pick => pick.setKey).sort()).toEqual(["C", "C", "D", "D", "D"])
  })
})

const hero = (key: string): Character => ({
  key,
  level: 90,
  ascension: 6,
  constellation: 0,
  talent: { auto: 1, skill: 1, burst: 1 },
})
const MAINS = {
  flower: "hp",
  plume: "atk",
  sands: "atk_",
  goblet: "pyro_dmg_",
  circlet: "critRate_",
}
/** Five pieces of a set with the same substats, worn by `location`. */
const five = (setKey: string, substats: Substat[], location = ""): Artifact[] =>
  SLOTS.map(slot => ({ ...piece(setKey, slot, 0, MAINS[slot]), substats, location }))
const at = (list: Artifact[], index: number) => {
  const found = list[index]
  if (!found) throw new Error("no such piece")
  return found
}
const LOW = [{ key: "critRate_", value: 5 }]
const MID = [{ key: "critRate_", value: 8 }]
const CRIT = [
  { key: "critRate_", value: 10 },
  { key: "critDMG_", value: 20 },
]
const want = (worn: Artifact[], others: Artifact[]) => ({
  character: hero("Arlecchino"),
  weapon: undefined,
  worn,
  pool: [...worn, ...others],
  expected: false,
})

describe("suggestGear", () => {
  const ask = (worn: Artifact[], others: Artifact[], need = NO_NEED, goal: GearGoal = {}) =>
    suggestGear(want(worn, others), need, goal)

  it("keeps what is worn when nothing does better", () => {
    const worn = five("GladiatorsFinale", CRIT, "Arlecchino")
    const result = ask(worn, five("NoblesseOblige", [{ key: "critRate_", value: 9 }]))
    expect(result?.picks).toEqual(worn)
    expect(result?.next).toEqual(result?.now)
  })

  it("completes a set with other main stats when those asked for are too few", () => {
    const gladiator = five("GladiatorsFinale", CRIT, "Arlecchino")
    const noblesse = five("NoblesseOblige", CRIT)
    const flower = { ...at(noblesse, 0), location: "Arlecchino" }
    const sands = { ...at(noblesse, 2), mainStatKey: "enerRech_" }
    const need = {
      ways: [[{ key: "GladiatorsFinale", count: 4 }]],
      mains: { sands: ["enerRech_"] },
    }
    const result = ask([flower, ...gladiator.slice(1)], [sands], need)
    expect(result?.picks?.map(pick => pick.setKey)).toEqual([
      "NoblesseOblige",
      ...SLOTS.slice(1).map(() => "GladiatorsFinale"),
    ])
  })

  it("swaps a leveled piece for a better unleveled one only when levelling is counted", () => {
    // Three rolls of crit in the leveled piece, two in the other with five still to come.
    const worn = five("GladiatorsFinale", CRIT, "Arlecchino").map(each => ({ ...each, level: 20 }))
    const start = [
      { key: "critRate_", value: 3.9 },
      { key: "critDMG_", value: 7.8 },
      { key: "atk_", value: 5.8 },
      { key: "eleMas", value: 23 },
    ]
    const fresh = { ...at(five("GladiatorsFinale", start), 0), level: 0 }
    const flower = (expected: boolean) =>
      suggestGear({ ...want(worn, [fresh]), expected }, NO_NEED, {})?.picks?.[0]
    expect(flower(false)).toBe(worn[0])
    expect(flower(true)).toBe(fresh)
  })

  it("puts an unleveled piece in an empty slot", () => {
    const worn = five("GladiatorsFinale", LOW, "Arlecchino").slice(1)
    const fresh = { ...at(five("GladiatorsFinale", CRIT), 0), level: 0 }
    expect(ask(worn, [fresh])?.picks?.[0]).toBe(fresh)
  })

  const withCirclet = (list: Artifact[], mainStatKey: string) =>
    list.map(each => (each.slotKey === "circlet" ? { ...each, mainStatKey } : each))
  const RICH = [
    { key: "critRate_", value: 14 },
    { key: "critDMG_", value: 14 },
  ]

  it("takes CRIT DMG once CRIT Rate in battle is full", () => {
    // Mavuika's Obsidian Codex adds 40 to CRIT Rate: with a circlet of it, over 100.
    const pool = withCirclet(five("ObsidianCodex", RICH), "critRate_")
    const spare = withCirclet(five("ObsidianCodex", RICH), "critDMG_").slice(4)
    const wanted = { ...want([], [...pool, ...spare]), character: hero("Mavuika") }
    const need = { ways: [[{ key: "ObsidianCodex", count: 4 }]], mains: {} }
    const full = suggestGear(wanted, need, {})
    expect(full?.picks?.[4]?.mainStatKey).toBe("critDMG_")
    expect(full?.next?.critRate).toBeGreaterThan(100)
    // By stat weights, what CRIT Rate goes past the cap counts for nothing either.
    const weighed = suggestGear(wanted, need, { entry: BY_WEIGHTS })
    expect(weighed?.picks?.[4]?.mainStatKey).toBe("critDMG_")
  })

  it("leaves out what goes past the player's most of a stat", () => {
    const pool = [
      ...withCirclet(five("GladiatorsFinale", LOW), "critRate_"),
      ...withCirclet(five("GladiatorsFinale", LOW), "critDMG_").slice(4),
    ]
    const under = (max?: number) => ask([], pool, NO_NEED, { limits: { critRate_: { max } } })
    expect(under()?.picks?.[4]?.mainStatKey).toBe("critRate_")
    // 5 to start with and 5 from each piece: exactly as much is still inside.
    expect(under(30)?.picks?.[4]?.mainStatKey).toBe("critDMG_")
    expect(under(30)?.next?.stats.critRate_).toBeCloseTo(30)
    expect(under(30)?.closest).toBeUndefined()
    expect(under(29)?.closest?.stats.critRate_).toBeCloseTo(30)
  })

  it("comes as close as it can to the default's Energy Recharge, but asks for the player's", () => {
    const strong = five("GladiatorsFinale", CRIT)
    const charged = five("GladiatorsFinale", [{ key: "enerRech_", value: 12 }])
    const both = [...strong, ...charged]
    const count = (goal: GearGoal) =>
      ask([], both, NO_NEED, goal)?.picks?.filter(piece => charged.includes(piece)).length
    expect(count({})).toBe(0)
    for (const goal of [
      (min: number): GearGoal => ({ erFloor: min }),
      (min: number): GearGoal => ({ limits: { enerRech_: { min } } }),
    ]) {
      expect(count(goal(100))).toBe(0)
      expect(count(goal(120))).toBe(2)
    }
    const never = ask([], both, NO_NEED, { erFloor: 200 })
    expect(never?.picks).toEqual(charged)
    // 40% missing, in rolls of 5.5%.
    expect(never?.next?.short).toBeCloseTo(40 / 5.5)
    expect(never?.closest).toBeUndefined()
    // The same amount entered: what is worn stays, and the closest is told of.
    const worn = five("NoblesseOblige", LOW, "Arlecchino")
    const asked = ask(worn, both, NO_NEED, { limits: { enerRech_: { min: 200 } } })
    expect(asked?.picks).toEqual(worn)
    expect(asked?.next).toEqual(asked?.now)
    expect(asked?.closest?.stats.enerRech_).toBeCloseTo(160)
  })

  it("counts flat and percent stats towards a range alike", () => {
    const strong = five("GladiatorsFinale", CRIT)
    const wanted = { ...want([], []), character: hero("HuTao") }
    for (const stat of ["hp", "atk", "def"] as const) {
      const bare = suggestGear({ ...wanted, pool: strong }, NO_NEED, {})?.next?.stats[stat] ?? 0
      for (const substat of [
        { key: stat, value: 100 },
        { key: `${stat}_`, value: 20 },
      ]) {
        const more = five("GladiatorsFinale", [substat])
        const pool = [...strong, ...more]
        const found = suggestGear({ ...wanted, pool }, NO_NEED, {
          limits: { [stat]: { min: Math.ceil(bare) + 50 } },
        })
        expect(found?.closest).toBeUndefined()
        expect(found?.picks?.some(piece => more.includes(piece))).toBe(true)
        expect(found?.next?.stats[stat]).toBeGreaterThanOrEqual(Math.ceil(bare) + 50)
      }
    }
  })

  it("counts the bonuses of sets that come together towards a range", () => {
    // Two pieces of Gladiator's Finale give 18% ATK, which only the pieces themselves tell.
    const names = ["GladiatorsFinale", "GladiatorsFinale", "Berserker", "Gambler", "Instructor"]
    const pool = names.map((name, slot) => at(five(name, LOW), slot))
    const atk = ask([], pool)?.next?.stats.atk ?? 0
    const spare = at(five("Scholar", LOW), 0)
    const under = ask([], [...pool, spare], NO_NEED, { limits: { atk: { max: atk - 1 } } })
    expect(under?.closest).toBeUndefined()
    expect(under?.picks).toContain(spare)
    const reached = ask([], [...pool, { ...spare, substats: CRIT }], NO_NEED, {
      limits: { atk: { min: Math.floor(atk) } },
    })
    expect(reached?.closest).toBeUndefined()
    expect(reached?.picks).toEqual(pool)
  })

  it("goes by the artifact score where the entry's number has reached its limit", () => {
    // Iansan's bonus to ATK stops at a limit, far below this much ATK.
    const attack = [{ key: "atk_", value: 40 }]
    const plain = five("ScrollOfTheHeroOfCinderCity", attack)
    const better = five("ScrollOfTheHeroOfCinderCity", [
      ...attack,
      { key: "enerRech_", value: 5 },
      { key: "critRate_", value: 3 },
    ])
    const wanted = { ...want([], [...plain, ...better]), character: hero("Iansan") }
    const entry = goalOf(hero("Iansan"), presetBuilds("Iansan")[0]).entry
    expect(entry).toBeDefined()
    expect(suggestGear(wanted, NO_NEED, { entry })?.picks).toEqual(better)
  })

  it("comes inside a range where the entry's number has reached its limit", () => {
    // The one circlet that heals is worth the least of all, and the number tells none of them apart.
    const attack = five("ScrollOfTheHeroOfCinderCity", [{ key: "atk_", value: 40 }])
    // Each has more of something than the others, so none stands for another.
    const circlets = Array.from({ length: 12 }, (_, i) =>
      at(
        five("GladiatorsFinale", [
          { key: "critRate_", value: 10 + i },
          { key: "critDMG_", value: 40 - 2 * i },
        ]),
        4,
      ),
    )
    const healing = { ...at(five("GladiatorsFinale", []), 4), mainStatKey: "heal_" }
    const wanted = { ...want([], [...attack, ...circlets, healing]), character: hero("Iansan") }
    const { entry } = goalOf(hero("Iansan"), presetBuilds("Iansan")[0])
    const found = suggestGear(wanted, NO_NEED, { entry, limits: { heal_: { min: 17 } } })
    expect(found?.closest).toBeUndefined()
    expect(found?.picks?.[4]).toBe(healing)
  })

  it("falls back on the default build's entry where the player's is not there", () => {
    const pool = five("GladiatorsFinale", CRIT)
    const entry = (goal: GearGoal) => ask([], pool, NO_NEED, goal)?.next?.entry
    const usual = entry({})
    expect(entry({ entry: "gone", fallback: BY_WEIGHTS })).toBe(BY_WEIGHTS)
    expect(entry({ entry: "gone", fallback: "gone too" })).toBe(usual)
    expect(entry({ entry: "gone" })).toBe(usual)
  })

  it("has no suggestion for a character without a score", () => {
    const pool = five("NoblesseOblige", CRIT)
    const wanted = { character: hero("Manekin"), weapon: undefined, worn: [], pool, expected: true }
    expect(suggestGear(wanted, NO_NEED, {})).toBeUndefined()
  })
})

describe("gearFor", () => {
  const build = (id: string, sets: string[], sands: string[] = []): GearBuild => ({
    id,
    name: "",
    sets,
    mains: { sands, goblet: [], circlet: [] },
  })
  /** How many pieces of each set were picked. */
  const sets = (geared: Geared | undefined) => {
    const counts: Record<string, number> = {}
    for (const { setKey } of geared?.picks ?? []) {
      counts[setKey] = (counts[setKey] ?? 0) + 1
    }
    return counts
  }
  const builds = [build("g", ["GladiatorsFinale"]), build("b", ["BloodstainedChivalry"])]
  const others = [...five("NoblesseOblige", CRIT), ...five("BloodstainedChivalry", MID)]

  it("gears by what the player picked", () => {
    const wanted = want(five("GladiatorsFinale", LOW, "Arlecchino"), others)
    const any = gearFor(wanted, builds, ANY)
    expect(any?.by).toBe(ANY)
    expect(sets(any)).toEqual({ NoblesseOblige: 5 })
    const picked = gearFor(wanted, builds, "b")
    expect(picked?.by).toBe("b")
    expect(sets(picked)).toEqual({ BloodstainedChivalry: 4, NoblesseOblige: 1 })
    const current = gearFor(wanted, builds, CURRENT)
    expect(current?.by).toBe(CURRENT)
    expect(sets(current)).toEqual({ GladiatorsFinale: 4, NoblesseOblige: 1 })
  })

  it("keeps to a build the worn pieces already make up", () => {
    const geared = gearFor(
      want(five("GladiatorsFinale", LOW, "Arlecchino"), others),
      builds,
      undefined,
    )
    expect(geared?.by).toBe("g")
    expect(geared?.short).toBe(false)
    expect(sets(geared)).toEqual({ GladiatorsFinale: 4, NoblesseOblige: 1 })
  })

  it("goes by the first build while none is picked, whatever sets are worn", () => {
    const wanted = want(
      five("BloodstainedChivalry", LOW, "Arlecchino"),
      five("GladiatorsFinale", CRIT),
    )
    for (const picked of [undefined, "deleted"]) {
      const geared = gearFor(wanted, builds, picked)
      expect(geared?.by).toBe("g")
      expect(geared?.unadvised).toBe(false)
      expect(sets(geared)).toEqual({ GladiatorsFinale: 5 })
    }
  })

  it("shows a loss for the default build's sets, but advises it only where the player asked", () => {
    const worn = five("GladiatorsFinale", MID, "Arlecchino")
    const wanted = want(worn, five("BloodstainedChivalry", LOW))
    const [first, second] = builds
    if (!first || !second) throw new Error("no builds")
    // The same build as the default, and as another one the player picked.
    for (const [list, picked, unadvised] of [
      [[second, first], undefined, true],
      [[second, first], "b", true],
      [[first, second], "b", false],
    ] as const) {
      const geared = gearFor(wanted, list, picked)
      expect(geared?.by).toBe("b")
      expect(sets(geared)).toMatchObject({ BloodstainedChivalry: 4 })
      expect(geared?.next?.value).toBeLessThan(geared?.now.value ?? 0)
      expect(geared?.unadvised).toBe(unadvised)
    }
  })

  describe("a loss for the Energy Recharge asked for", () => {
    const [preset] = presetBuilds("Xiangling")
    const set = preset?.sets[0] ?? ""
    const { erFloor = 0 } = goalOf(hero("Xiangling"), preset)
    const charge = (value: number) => ({ key: "enerRech_", value })
    const worn = five(set, [...CRIT, charge(4)], "Xiangling")
    const charged = five(set, [charge(20)])
    const wanted = { ...want(worn, charged), character: hero("Xiangling") }
    const first = preset ?? build("none", [])
    // Made from the default build, so it has the same Energy Recharge by default.
    const second = { ...first, id: "second" }

    it("is not advised where only the default asks for it", () => {
      const geared = gearFor(wanted, [first, second], undefined)
      expect(geared?.next?.stats.enerRech_).toBeGreaterThan(geared?.now.stats.enerRech_ ?? 0)
      expect(geared?.next?.value).toBeLessThan(geared?.now.value ?? 0)
      expect(geared?.unadvised).toBe(true)
    })

    it("is advised once the player picked something else", () => {
      for (const picked of ["second", CURRENT, ANY]) {
        const geared = gearFor(wanted, [first, second], picked)
        expect(geared?.next?.value).toBeLessThan(geared?.now.value ?? 0)
        expect(geared?.unadvised).toBe(false)
      }
    })

    it("is advised where the player entered an amount it reaches, and left where it cannot", () => {
      const asking = (min: number) =>
        gearFor(wanted, [{ ...first, limits: { enerRech_: { min } } }], undefined)
      const now = gearFor(wanted, [first], undefined)?.now.stats.enerRech_ ?? 0
      const reached = asking(Math.floor(now) + 10)
      expect(reached?.next?.value).toBeLessThan(reached?.now.value ?? 0)
      expect(reached?.unadvised).toBe(false)
      expect(reached?.closest).toBeUndefined()
      const missed = asking(400)
      expect(missed?.picks).toEqual(worn)
      expect(missed?.unadvised).toBe(false)
      expect(missed?.closest?.stats.enerRech_).toBeGreaterThan(now)
      // The amount the default asks for, entered by the player, is no longer only come close to.
      const far = { ...wanted, pool: worn }
      expect(gearFor(far, [first], undefined)?.closest).toBeUndefined()
      const own = { ...first, limits: { enerRech_: { min: erFloor } } }
      expect(gearFor(far, [own], undefined)?.closest).toBeDefined()
    })

    it("is not advised for a range that the pieces worn are inside of", () => {
      const own = { ...first, limits: { critRate_: { max: 100 } } }
      const geared = gearFor(wanted, [own], undefined)
      expect(geared?.next?.value).toBeLessThan(geared?.now.value ?? 0)
      expect(geared?.unadvised).toBe(true)
    })
  })

  it("keeps the build's sets where none of them are inside a range", () => {
    // Any set would do, but the sets are asked for as well.
    const worn = five("GladiatorsFinale", CRIT, "Arlecchino")
    const mastery = five("NoblesseOblige", [{ key: "eleMas", value: 80 }])
    const limits = { eleMas: { min: 200 } }
    const own = [{ ...build("g", ["GladiatorsFinale"]), limits }]
    const geared = gearFor(want(worn, mastery), own, undefined)
    expect(geared).toMatchObject({ by: "g", short: false, picks: worn })
    expect(geared?.closest?.stats.eleMas).toBeCloseTo(80)
    expect(gearFor(want(worn, mastery), own, ANY)?.closest).toBeUndefined()
    // Where the sets cannot be made up any will do, still inside the range.
    const missing = [{ ...build("t", ["ThunderingFury"]), limits }]
    const any = gearFor(want(worn, mastery), missing, undefined)
    expect(any).toMatchObject({ by: ANY, short: true })
    expect(any?.closest).toBeUndefined()
    expect(any?.next?.stats.eleMas).toBeGreaterThanOrEqual(200)
    // What someone before took is gone all the same.
    const taken = { ...want(worn, []), pool: worn.slice(1) }
    expect(gearFor(taken, own, undefined)?.picks).toEqual(worn.slice(1))
  })

  it("takes the first build saved as picked for none picked", () => {
    const worn = five("GladiatorsFinale", CRIT, "Arlecchino")
    const spare = { ...at(five("GladiatorsFinale", CRIT), 2), mainStatKey: "enerRech_" }
    const own = [build("g", ["GladiatorsFinale"], ["enerRech_"]), build("b", ["ThunderingFury"])]
    const wanted = want(worn, [spare, ...five("BloodstainedChivalry", LOW)])
    expect(gearFor(wanted, own, "g")).toEqual(gearFor(wanted, own, undefined))
  })

  it("keeps the sets worn, and fills what is empty, when any set is allowed", () => {
    // Four pieces and their effect; the rest of the bag, each of another set, is a little better.
    const worn = five("CrimsonWitchOfFlames", MID, "HuTao").slice(1)
    const names = ["Berserker", "Gambler", "Instructor", "Scholar", "TheExile"]
    const others = names.map((name, slot) => at(five(name, [{ key: "critRate_", value: 9 }]), slot))
    const geared = gearFor({ ...want(worn, others), character: hero("HuTao") }, [], ANY)
    expect(geared?.picks).toEqual([others[0], ...worn])
    expect(geared?.next?.value).toBeGreaterThan(geared?.now.value ?? 0)
  })

  it("advises no lower number for what the player did not ask for", () => {
    const keys = ["HuTao", "Ganyu", "Bennett", "Thoma", "Citlali", "KaedeharaKazuha", "Furina"]
    for (const [seed, key] of keys.entries()) {
      const own = presetBuilds(key)
      const names = [...new Set(own.flatMap(each => each.sets)), "Berserker"]
      const pieces = drawn(seed + 1, names, 3)
      const worn = SLOTS.flatMap(slot =>
        pieces.filter(each => each.slotKey === slot && each.setKey === "Berserker").slice(0, 1),
      )
      const wanted = { ...want(worn, []), pool: pieces, character: hero(key) }
      const geared = gearFor(wanted, own, undefined)
      const lower = (geared?.next?.value ?? -1) < (geared?.now.value ?? -1) * (1 - 1e-9)
      expect(geared?.unadvised).toBe(lower)
    }
  })

  describe("where the pieces cannot make up the first build", () => {
    const missing = build("t", ["ThunderingFury"])
    /** Makes these the default builds, each with its tags and entry. */
    const defaults = (...list: [id: string, set: string, tags?: string[], entry?: string][]) =>
      setPresets({
        version: JSON.stringify(list),
        updatedAt: "",
        byCharacter: {
          Arlecchino: list.map(
            ([id, set, tags, entry]): Preset => ({
              id,
              set,
              mains: { sands: [], goblet: [], circlet: [] },
              weights: { atk: 75, cpct: 100, cdmg: 100 },
              tags,
              entry,
            }),
          ),
        },
      })
    beforeEach(() =>
      defaults(
        ["t", "ThunderingFury", ["damage", "on-field"]],
        ["g", "GladiatorsFinale", ["damage", "on-field"]],
        ["b", "BloodstainedChivalry", ["damage", "off-field"]],
      ),
    )
    afterEach(() => setPresets(BUNDLED_PRESETS))

    it("goes by the next one they can make up", () => {
      // Another set does more, but the second build is a way to play the character too.
      const pool = [...five("BloodstainedChivalry", LOW), ...five("NoblesseOblige", CRIT)]
      const second = build("b", ["BloodstainedChivalry"])
      const own = [missing, build("g", ["GladiatorsFinale"]), second]
      const geared = gearFor(want([], pool), own, undefined)
      expect(geared).toMatchObject({ by: "b", short: true, unadvised: false })
      expect(sets(geared)).toEqual({ BloodstainedChivalry: 4, NoblesseOblige: 1 })
      expect(goalBuild(own, undefined, "b")).toBe(second)
    })

    it("passes over one for something else, or that does not say what it is for", () => {
      const pool = five("BloodstainedChivalry", CRIT)
      const by = (first: string[] | undefined, second: string[] | undefined) => {
        defaults(["t", "ThunderingFury", first], ["b", "BloodstainedChivalry", second])
        return gearFor(want([], pool), presetBuilds("Arlecchino"), undefined)?.by
      }
      expect(by(["damage"], ["damage"])).toBe("b")
      expect(by(["support"], ["off-field", "support"])).toBe("b")
      expect(by(["damage"], ["support"])).toBe(ANY)
      expect(by(["support"], ["damage"])).toBe(ANY)
      expect(by(["damage"], undefined)).toBe(ANY)
      expect(by(undefined, ["damage"])).toBe(ANY)
      expect(by(undefined, undefined)).toBe(ANY)
    })

    it("passes over one picked by something else", () => {
      const battle = battleOf(hero("Arlecchino"), undefined, [])
      const usual = battle?.usual?.title
      const other = battle?.entries.find(({ title }) => title !== usual)?.title
      if (!usual || !other) throw new Error("no entries")
      const pool = five("BloodstainedChivalry", CRIT)
      const by = (first: string | undefined, second: string | undefined) => {
        const tags = ["damage"]
        defaults(["t", "ThunderingFury", tags, first], ["b", "BloodstainedChivalry", tags, second])
        return gearFor(want([], pool), presetBuilds("Arlecchino"), undefined)?.by
      }
      // miao-plugin's default is the same whether or not it is named.
      expect(by(undefined, usual)).toBe("b")
      expect(by(BY_WEIGHTS, BY_WEIGHTS)).toBe("b")
      expect(by(undefined, BY_WEIGHTS)).toBe(ANY)
      expect(by(BY_WEIGHTS, undefined)).toBe(ANY)
      expect(by(undefined, other)).toBe(ANY)
    })

    it("passes over one whose main stats they do not have, worn or not", () => {
      const own = [missing, build("b", ["BloodstainedChivalry"], ["eleMas"])]
      const pieces = (sands: string, location = "") =>
        five("BloodstainedChivalry", CRIT, location).map(each =>
          each.slotKey === "sands" ? { ...each, mainStatKey: sands } : each,
        )
      expect(gearFor(want([], pieces("eleMas")), own, undefined)?.by).toBe("b")
      expect(gearFor(want([], pieces("atk_")), own, undefined)?.by).toBe(ANY)
      expect(gearFor(want(pieces("atk_", "Arlecchino"), []), own, undefined)?.by).toBe(ANY)
      // Any piece with it will do: the other four make up the set.
      const free = { ...at(five("NoblesseOblige", LOW), 2), mainStatKey: "eleMas" }
      expect(gearFor(want([], [...pieces("atk_"), free]), own, undefined)?.by).toBe("b")
      // One in the bag takes the place of a worn one without it.
      const worn = at(pieces("atk_", "Arlecchino"), 2)
      const bag = pieces("eleMas")
      const geared = gearFor(want([worn], bag), own, undefined)
      expect(geared?.by).toBe("b")
      expect(geared?.picks).toEqual(bag)
    })

    it("does not mind the main stat of a pinned piece", () => {
      const own = [missing, build("b", ["BloodstainedChivalry"], ["eleMas"])]
      const pin = at(five("NoblesseOblige", LOW), 2)
      const pool = five("BloodstainedChivalry", CRIT).toSpliced(2, 1)
      const geared = gearFor({ ...want([], [...pool, pin]), pins: [pin] }, own, undefined)
      expect(geared?.by).toBe("b")
      expect(geared?.picks?.[2]).toBe(pin)
    })

    it("passes over one picked by other weights, unless the player's own count", () => {
      const by = (def: number, weights?: { atk: number }) => {
        const mains = { sands: [], goblet: [], circlet: [] }
        const common = { entry: BY_WEIGHTS, tags: ["damage"], mains }
        const own = { atk: 75, cpct: 100 }
        const byCharacter = {
          Arlecchino: [
            { ...common, id: "t", set: "ThunderingFury", weights: own },
            { ...common, id: "b", set: "BloodstainedChivalry", weights: { ...own, def } },
          ],
        }
        setPresets({ version: `weights ${def}`, updatedAt: "", byCharacter })
        const wanted = { ...want([], five("BloodstainedChivalry", CRIT)), weights }
        return gearFor(wanted, presetBuilds("Arlecchino"), undefined)?.by
      }
      expect(by(0)).toBe("b")
      expect(by(50)).not.toBe("b")
      expect(by(50, { atk: 100 })).toBe("b")
    })

    it("lets a goblet it cannot rate go for one whose main stats all fit", () => {
      const other = build("b", ["BloodstainedChivalry"], ["eleMas"])
      const goblets = ["pyro_dmg_", "hydro_dmg_"]
      const own = [missing, { ...other, mains: { ...other.mains, goblet: goblets } }]
      const hydro = {
        ...at(five("NoblesseOblige", LOW, "Arlecchino"), 3),
        mainStatKey: "hydro_dmg_",
      }
      // With it, only the set's sands of another main stat makes up the set.
      const free = { ...at(five("NoblesseOblige", LOW), 2), mainStatKey: "eleMas" }
      const pool = five("BloodstainedChivalry", CRIT).map(each =>
        each.slotKey === "goblet" ? { ...each, mainStatKey: "pyro_dmg_" } : each,
      )
      const geared = gearFor(want([hydro], [...pool, free]), own, undefined)
      expect(geared).toMatchObject({ by: "b", unrated: false })
      expect(geared?.picks?.[2]).toBe(free)
    })

    it("takes any set where they make up none", () => {
      const pool = five("NoblesseOblige", LOW)
      expect(gearFor(want([], pool), [missing, ...builds], undefined)).toMatchObject({
        by: ANY,
        short: true,
      })
    })

    it("tries no other for one the player picked", () => {
      const pool = five("GladiatorsFinale", LOW)
      const own = [build("g", ["GladiatorsFinale"]), missing]
      expect(gearFor(want([], pool), own, "t")).toMatchObject({ by: ANY, short: true })
    })

    it("passes over one that does worse than what is worn", () => {
      const worn = five("NoblesseOblige", CRIT, "Arlecchino")
      const rich = five("BloodstainedChivalry", [...CRIT, { key: "atk_", value: 10 }])
      const own = [missing, ...builds]
      const wanted = want(worn, [...five("GladiatorsFinale", LOW), ...rich])
      expect(gearFor(wanted, own, undefined)).toMatchObject({ by: "b", unadvised: false })
      const poor = want(worn, five("GladiatorsFinale", LOW))
      expect(gearFor(poor, own, undefined)).toMatchObject({ by: ANY, picks: worn })
    })

    it("passes over one whose ranges they do not come inside of", () => {
      const pool = [...five("GladiatorsFinale", LOW), ...five("BloodstainedChivalry", LOW)]
      const far = { ...build("g", ["GladiatorsFinale"]), limits: { eleMas: { min: 900 } } }
      const own = [missing, far, build("b", ["BloodstainedChivalry"])]
      expect(gearFor(want([], pool), own, undefined)).toMatchObject({ by: "b", short: true })
    })
  })

  describe("the sets worn, where the default's are not advised", () => {
    const own = [build("b", ["BloodstainedChivalry"])]
    const worn = five("GladiatorsFinale", MID, "Arlecchino")
    const loss = five("BloodstainedChivalry", LOW)
    const [flower, plume] = five("GladiatorsFinale", CRIT)
    if (!flower || !plume) throw new Error("no pieces")

    it("tells what they come to with better pieces, as picking CURRENT does", () => {
      const wanted = want(worn, [...loss, flower, plume])
      const geared = gearFor(wanted, own, undefined)
      expect(geared?.unadvised).toBe(true)
      const current = gearFor(wanted, own, CURRENT)
      expect(current?.picks).toEqual([flower, plume, ...worn.slice(2)])
      expect(geared?.keeping).toEqual({ now: current?.now, next: current?.next, swaps: 2 })
      expect(current?.keeping).toBeUndefined()
    })

    it("tells nothing where that is no better, or no set is worn", () => {
      const same = gearFor(want(worn, loss), own, undefined)
      expect(same?.unadvised).toBe(true)
      expect(same?.keeping).toBeUndefined()
      const names = ["GladiatorsFinale", "Berserker", "Gambler", "Instructor", "Scholar"]
      const mixed = names.map((name, slot) => at(five(name, CRIT, "Arlecchino"), slot))
      const better = { ...flower, substats: [...CRIT, { key: "atk_", value: 10 }] }
      const none = gearFor(want(mixed, [...loss, better]), own, undefined)
      expect(none?.unadvised).toBe(true)
      expect(none?.keeping).toBeUndefined()
    })
  })

  describe("a goblet of another element", () => {
    const goblet = (mainStatKey: string, substats: Substat[], location = "") => ({
      ...at(five("GladiatorsFinale", substats, location), 3),
      mainStatKey,
    })
    const own = (...mains: string[]) => {
      const { mains: all, ...rest } = build("g", ["GladiatorsFinale"])
      return [{ ...rest, mains: { ...all, goblet: mains } }]
    }
    const hydro = goblet("hydro_dmg_", LOW, "Arlecchino")
    const worn = five("GladiatorsFinale", LOW, "Arlecchino").with(3, hydro)
    const pyro = goblet("pyro_dmg_", CRIT)

    it("stays where the build has it, whatever else there is", () => {
      const geared = gearFor(want(worn, [pyro]), own("pyro_dmg_", "hydro_dmg_"), undefined)
      expect(geared?.picks?.[3]).toBe(hydro)
      expect(geared?.unrated).toBe(true)
      // The rest is picked as ever.
      const flower = at(five("GladiatorsFinale", CRIT), 0)
      const more = gearFor(want(worn, [pyro, flower]), own("pyro_dmg_", "hydro_dmg_"), undefined)
      expect(more?.picks).toEqual([flower, ...worn.slice(1)])
    })

    it("goes where the build does not have it", () => {
      const geared = gearFor(want(worn, [pyro]), own("pyro_dmg_"), undefined)
      expect(geared?.picks?.[3]).toBe(pyro)
      expect(geared?.unrated).toBe(false)
    })

    it("goes where the build cannot be made up with it, or another took it", () => {
      const rest = five("NoblesseOblige", LOW, "Arlecchino").with(3, hydro)
      const mixed = { ...hydro, setKey: "NoblesseOblige" }
      const pool = [...five("GladiatorsFinale", LOW).slice(0, 3), pyro]
      const wanted = want(rest.with(3, mixed), pool)
      const geared = gearFor(wanted, own("pyro_dmg_", "hydro_dmg_"), undefined)
      expect(geared).toMatchObject({ by: "g", short: false, unrated: false })
      const taken = { ...want(worn, [pyro]), pool: [...worn.toSpliced(3, 1), pyro] }
      const other = gearFor(taken, own("pyro_dmg_", "hydro_dmg_"), undefined)
      expect(other?.picks?.[3]).toBe(pyro)
      expect(other?.unrated).toBe(false)
    })

    it("counts for no more in the bag than its other stats", () => {
      const wearing = five("GladiatorsFinale", LOW, "Arlecchino")
      const spare = goblet("hydro_dmg_", LOW)
      const geared = gearFor(want(wearing, [spare]), own("pyro_dmg_", "hydro_dmg_"), undefined)
      expect(geared?.picks).toEqual(wearing)
      expect(geared?.unrated).toBe(false)
    })
  })

  it("keeps to the goal of the build picked when its sets cannot be made up", () => {
    const own = [
      { ...build("t", ["ThunderingFury"]), limits: { enerRech_: { min: 110 } } },
      { ...build("f", ["ThunderingFury"]), limits: { enerRech_: { min: 130 } } },
    ]
    const floor = (picked?: string) =>
      gearFor(want([], others), own, picked)?.limits?.enerRech_?.min
    expect([floor(), floor("t"), floor("f"), floor(ANY)]).toEqual([110, 110, 130, 110])
  })

  it("fills only empty slots by stat weights alone, and lets go of what others took", () => {
    const worn = five("NoblesseOblige", LOW, "Arlecchino")
    const others = five("BloodstainedChivalry", CRIT)
    const own = [{ ...build("t", ["ThunderingFury"]), entry: BY_WEIGHTS }]
    const partly = gearFor(want(worn.slice(1), others), own, undefined)
    expect(partly?.by).toBe(CURRENT)
    expect(partly?.picks).toEqual([others[0], ...worn.slice(1)])
    // Someone before has the flower: what is left of the worn pieces is no reason to stay.
    const taken = gearFor(
      { ...want(worn, others), pool: [...worn.slice(1), ...others] },
      own,
      undefined,
    )
    expect(taken).toMatchObject({ by: ANY, short: true })
    expect(taken?.picks).toHaveLength(5)
    expect(taken?.picks).not.toContain(worn[0])
  })

  it("does not break up what is worn by stat weights alone", () => {
    const worn = five("NoblesseOblige", LOW, "Arlecchino")
    const own = [{ ...build("t", ["ThunderingFury"]), entry: BY_WEIGHTS }]
    const geared = gearFor(want(worn, five("BloodstainedChivalry", CRIT)), own, undefined)
    expect(geared).toMatchObject({ by: CURRENT, short: true })
    expect(geared?.picks).toEqual(worn)
  })

  it("breaks up what is worn by stat weights alone where it is outside a range", () => {
    const worn = five("NoblesseOblige", LOW, "Arlecchino")
    const mastery = five("BloodstainedChivalry", [{ key: "eleMas", value: 80 }])
    const asking = (min: number) => [
      { ...build("t", ["ThunderingFury"]), entry: BY_WEIGHTS, limits: { eleMas: { min } } },
    ]
    const geared = gearFor(want(worn, mastery), asking(200), undefined)
    expect(geared).toMatchObject({ by: ANY, short: true, unadvised: false })
    expect(geared?.closest).toBeUndefined()
    expect(geared?.next?.stats.eleMas).toBeGreaterThanOrEqual(200)
    // None at all are inside this one: the closest is of all the pieces, not of those worn.
    const missed = gearFor(want(worn, mastery), asking(900), undefined)
    expect(missed?.picks).toEqual(worn)
    expect(missed?.closest?.stats.eleMas).toBeCloseTo(400)
  })

  it("gears by any pieces when no build can be met, and says so", () => {
    const pool = five("NoblesseOblige", CRIT)
    const geared = gearFor(want([], pool), [build("t", ["ThunderingFury"])], undefined)
    expect(geared?.by).toBe(ANY)
    expect(geared?.short).toBe(true)
    expect(sets(geared)).toEqual({ NoblesseOblige: 5 })
    expect(gearFor(want([], pool), [], undefined)?.short).toBe(false)
    // A build the player picked that cannot be met is no different.
    const asked = gearFor(want([], pool), [build("t", ["ThunderingFury"])], "t")
    expect(asked?.by).toBe(ANY)
    expect(asked?.short).toBe(true)
    expect(gearFor(want([], pool), [], CURRENT)?.short).toBe(false)
  })

  it("leaves a build's main stats aside for a piece worn, unless the build was picked", () => {
    const worn = five("GladiatorsFinale", CRIT, "Arlecchino")
    // Energy Recharge counts for less than ATK, so the sands asked for scores lower.
    const spare = { ...at(five("GladiatorsFinale", CRIT), 2), mainStatKey: "enerRech_" }
    const own = [build("g", ["GladiatorsFinale"], ["enerRech_"])]
    const auto = gearFor(want(worn, [spare]), own, undefined)
    expect(auto?.picks).toEqual(worn)
    const second = [build("t", ["ThunderingFury"]), ...own]
    expect(gearFor(want(worn, [spare]), second, "g")?.picks?.[2]).toBe(spare)
  })
})

/** Pieces with rolls drawn from a fixed sequence, so every run sees the same. */
function drawn(seed: number, sets: readonly string[], each: number): Artifact[] {
  let state = seed
  const next = (n: number) => {
    state = (state * 1664525 + 1013904223) % 2 ** 32
    return Math.floor((state / 2 ** 32) * n)
  }
  const from = <T>(list: readonly T[]): T => list[next(list.length)] as T
  const mains: Record<SlotKey, readonly string[]> = {
    flower: ["hp"],
    plume: ["atk"],
    sands: ["atk_", "hp_", "eleMas", "enerRech_"],
    goblet: ["pyro_dmg_", "atk_", "hp_"],
    circlet: ["critRate_", "critDMG_", "atk_"],
  }
  const rolls: Record<string, number> = {
    hp_: 5,
    atk_: 5,
    atk: 17,
    eleMas: 20,
    critRate_: 3.3,
    critDMG_: 6.6,
    enerRech_: 5.5,
  }
  return SLOTS.flatMap(slot =>
    sets.flatMap(setKey =>
      Array.from({ length: each }, () => {
        const mainStatKey = from(mains[slot])
        const keys = Object.keys(rolls).filter(key => key !== mainStatKey)
        const substats = keys
          .splice(next(keys.length - 3), 4)
          .map(key => ({ key, value: (rolls[key] ?? 0) * (1 + next(4)) }))
        return { ...piece(setKey, slot, 0, mainStatKey), substats }
      }),
    ),
  )
}

/** The best pick there is for a need with one way, by trying them all. */
function enumerated(judge: Judge, pieces: readonly Artifact[], need: GearNeed) {
  const [way = []] = need.ways
  const sets: Sets = way.map(({ key, count }) => [key, count])
  const none = judge.start([])
  /** The panel with the bonuses of the sets that come together besides those asked for. */
  const panel = (sum: Sum, picks: readonly Artifact[]) => {
    const others = setsOf(picks).filter(([key]) => !sets.some(([own]) => own === key))
    return others.length === 0
      ? sum
      : judge.start(others).map((value, i) => value - (none[i] ?? 0) + (sum[i] ?? 0))
  }
  const lists = SLOTS.map(slot => pieces.filter(each => each.slotKey === slot))
  const rate = (sum: Sum, picks: readonly Artifact[], than?: Rate): Rate | undefined => {
    const all = panel(sum, picks)
    const at = {
      outside: judge.under(all) + judge.over(all),
      short: judge.short(sum),
      value: Number.MAX_VALUE,
      score: 0,
    }
    if (than && !better(at, than)) return undefined
    at.value = judge.value(sum, sets)
    return !than || better(at, than) ? at : undefined
  }
  let best: Rate | undefined
  const walk = (slot: number, sum: Sum, counts: readonly number[], picks: readonly Artifact[]) => {
    const missing = way.reduce(
      (total, { count }, i) => total + Math.max(0, count - (counts[i] ?? 0)),
      0,
    )
    if (missing > SLOTS.length - slot) return
    const list = lists[slot]
    if (!list) {
      best = rate(sum, picks, best) ?? best
      return
    }
    for (const each of list) {
      const of = way.findIndex(({ key }) => key === each.setKey)
      const next = of < 0 ? counts : counts.with(of, (counts[of] ?? 0) + 1)
      walk(slot + 1, plus(sum, judge.sumOf(each)), next, [...picks, each])
    }
  }
  walk(
    0,
    judge.start(sets),
    way.map(() => 0),
    [],
  )
  const found = bestGear(judge, pieces, need)
  const sum = found?.reduce((total, each) => plus(total, judge.sumOf(each)), judge.start(sets))
  return { best, found: sum && found && rate(sum, found) }
}

describe("the search against trying every pick", () => {
  const four = { ways: [[{ key: "CrimsonWitchOfFlames", count: 4 }]], mains: {} }
  const two = {
    ways: [
      [
        { key: "CrimsonWitchOfFlames", count: 2 },
        { key: "GladiatorsFinale", count: 2 },
      ],
    ],
    mains: {},
  }
  it.each<[string, string, GearNeed, GearGoal, boolean]>([
    ["four of a set", "HuTao", four, {}, false],
    ["two and two", "HuTao", two, {}, false],
    ["any set", "Arlecchino", NO_NEED, {}, false],
    ["stat weights", "HuTao", four, { entry: BY_WEIGHTS }, false],
    ["an Energy Recharge to reach", "Xiangling", four, { erFloor: 160 }, false],
    ["one out of reach", "Xiangling", two, { erFloor: 400 }, false],
    ["levels to come", "HuTao", four, {}, true],
    ["one most", "HuTao", four, { limits: { eleMas: { max: 60 } } }, false],
    ["two mosts", "HuTao", four, { limits: { critRate_: { max: 45 }, hp: { max: 26000 } } }, false],
    [
      "two leasts",
      "Xiangling",
      two,
      { limits: { enerRech_: { min: 150 }, eleMas: { min: 80 } } },
      false,
    ],
    [
      "three leasts no pick can meet",
      "Arlecchino",
      NO_NEED,
      { limits: { atk: { min: 1500 }, eleMas: { min: 300 }, enerRech_: { min: 170 } } },
      false,
    ],
    [
      "leasts and mosts",
      "HuTao",
      four,
      { limits: { hp: { min: 24000 }, eleMas: { min: 60, max: 120 }, critRate_: { max: 55 } } },
      false,
    ],
    [
      "a least and a most with any set",
      "Arlecchino",
      NO_NEED,
      { limits: { atk: { max: 1500 }, critRate_: { min: 50 } } },
      false,
    ],
    [
      "ranges by stat weights",
      "HuTao",
      two,
      { entry: BY_WEIGHTS, limits: { atk: { max: 1100 }, enerRech_: { min: 120 } } },
      false,
    ],
  ])("finds the best for %s", (_, key, need, goal, expected) => {
    for (const seed of [1, 2, 3]) {
      const pieces = drawn(seed, ["CrimsonWitchOfFlames", "GladiatorsFinale"], 3).map((each, i) =>
        expected && i % 3 === 0 ? { ...each, level: 0 } : each,
      )
      const judge = judgeOf({ ...want([], []), character: hero(key), expected }, goal)
      if (!judge) throw new Error("no judge")
      const { best, found } = enumerated(judge, pieces, need)
      expect(found?.outside).toBeCloseTo(best?.outside ?? -1, 6)
      expect(found?.short).toBeCloseTo(best?.short ?? -1, 6)
      expect(found?.value).toBeCloseTo(best?.value ?? -1, 4)
    }
  })

  /** The best over a need's ways, each searched alone and so in full. */
  function wayByWay(judge: Judge, pieces: readonly Artifact[], { ways, mains }: GearNeed) {
    let top: { found: Artifact[]; at: Rate } | undefined
    for (const way of ways) {
      const found = bestGear(judge, pieces, { ways: [way], mains })
      const at = found && readPieces(judge, found)
      if (found && at && (!top || better(at, top.at))) top = { found, at }
    }
    return top?.found
  }

  // More ways than are searched in full. Slow: every way is also searched alone.
  const SETS = [
    "CrimsonWitchOfFlames",
    "GladiatorsFinale",
    "ShimenawasReminiscence",
    "EmblemOfSeveredFate",
    "NoblesseOblige",
    "WanderersTroupe",
  ]
  it.each<[string, string, 4 | 2, number, GearGoal]>([
    ["four of any of six sets", "HuTao", 4, 6, {}],
    ["two and two of any of four sets", "HuTao", 2, 4, {}],
    ["two and two of any of six sets", "Arlecchino", 2, 6, {}],
    ["stat weights", "HuTao", 2, 5, { entry: BY_WEIGHTS }],
    ["an Energy Recharge to reach", "Xiangling", 2, 5, { erFloor: 160 }],
    [
      "four with a least and a most",
      "HuTao",
      4,
      6,
      { limits: { hp: { min: 24000 }, critRate_: { max: 55 } } },
    ],
    ["two and two with a least", "Xiangling", 2, 4, { limits: { enerRech_: { min: 150 } } }],
  ])(
    "finds what searching every way in full does for %s",
    (_, key, pieces, count, goal) => {
      const sets = SETS.slice(0, count)
      const need = buildNeed({
        id: "x",
        name: "",
        sets,
        pieces,
        mains: { sands: [], goblet: [], circlet: [] },
      })
      const judge = judgeOf({ ...want([], []), character: hero(key) }, goal)
      if (!judge) throw new Error("no judge")
      for (const seed of [1, 2]) {
        const pool = drawn(seed, sets, 3)
        const found = bestGear(judge, pool, need)
        expect(found).toBeDefined()
        expect(found).toEqual(wayByWay(judge, pool, need))
      }
    },
    20_000,
  )

  // With more pieces than the search looks at, what it looks for them by decides.
  it.each<[string, string, GearGoal, number, number]>([
    [
      "mosts of two stats",
      "HuTao",
      { limits: { hp: { max: 24000 }, critRate_: { max: 45 } } },
      10,
      8,
    ],
    ["a least that percents reach", "HuTao", { limits: { hp: { min: 27000 } } }, 10, 2],
    [
      "two leasts, one harder to reach",
      "Xiangling",
      { limits: { enerRech_: { min: 180 }, hp: { min: 18000 } } },
      8,
      2,
    ],
    [
      "a most by stat weights",
      "Arlecchino",
      { entry: BY_WEIGHTS, limits: { critRate_: { max: 30 } } },
      8,
      25,
    ],
  ])("finds the best among many pieces for %s", (_, key, goal, each, seed) => {
    const pieces = drawn(seed, ["CrimsonWitchOfFlames", "GladiatorsFinale"], each)
    const judge = judgeOf({ ...want([], []), character: hero(key) }, goal)
    if (!judge) throw new Error("no judge")
    const { best, found } = enumerated(judge, pieces, four)
    expect(found?.outside).toBeCloseTo(best?.outside ?? -1, 6)
    expect(found?.value).toBeCloseTo(best?.value ?? -1, 4)
  })
})
