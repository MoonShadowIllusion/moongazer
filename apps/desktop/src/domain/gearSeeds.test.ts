// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { averagePiece } from "./artifactValue"
import { ANY, BUNDLED_PRESETS, EMPTY_GEAR, type GearBuild, type GearData, goalOf } from "./gear"
import { judgeOf, readPieces } from "./gearJudge"
import { seedsOf, stronger } from "./gearSeedSearch"
import {
  type CharacterSeeds,
  packSeeds,
  type Seed,
  type SeedSlot,
  seedCount,
  seedList,
  unpackSeeds,
} from "./gearSeeds"
import { changeBy } from "./gearTeam"
import { type Artifact, type Character, SLOTS, type SlotKey, type Substat } from "./good"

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
const piece = (slotKey: SlotKey, setKey: string, more: Partial<Artifact> = {}): Artifact => ({
  setKey,
  slotKey,
  level: 20,
  rarity: 5,
  mainStatKey: MAINS[slotKey],
  location: "",
  lock: false,
  substats: [],
  unactivatedSubstats: [],
  astralMark: false,
  elixirCrafted: false,
  ...more,
})
const crit = (rate: number, damage: number): Substat[] => [
  { key: "critRate_", value: rate },
  { key: "critDMG_", value: damage },
]
const five = (setKey: string, more: Partial<Artifact> = {}) =>
  SLOTS.map(slot => piece(slot, setKey, more))
const FOUR = [...crit(3.5, 7), { key: "hp_", value: 5.3 }, { key: "eleMas", value: 21 }]
const account = (artifacts: Artifact[]) => ({
  characters: [hero("HuTao")],
  weapons: [],
  artifacts,
})
const gearWith = (build: Partial<GearBuild> | undefined, more: Partial<GearData> = {}) => ({
  ...EMPTY_GEAR,
  picked: { HuTao: build ? "b" : ANY },
  builds: {
    HuTao: [
      { id: "b", name: "", sets: [], mains: { sands: [], goblet: [], circlet: [] }, ...build },
    ],
  },
  ...more,
})
function found(artifacts: Artifact[], gear: GearData = gearWith(undefined)): CharacterSeeds {
  const seeds = seedsOf(account(artifacts), gear, "HuTao")
  if (!seeds) throw new Error("no seeds")
  return seeds
}
const slotOf = ({ slots }: CharacterSeeds, slot: SlotKey) => {
  const at = slots.find(each => each.slot === slot)
  if (!at) throw new Error(`no ${slot}`)
  return at
}
const chanceOf = (seeds: CharacterSeeds, artifact: Artifact) =>
  slotOf(seeds, artifact.slotKey).seeds.find(seed => seed.artifact === artifact)?.chance ?? 0

describe("stronger", () => {
  const from = { outside: 0, short: 2, value: 1000 }
  it("goes by the Energy Recharge missing before the number", () => {
    expect(stronger(from, { outside: 0, short: 3, value: 2000 })).toBe(false)
    expect(stronger(from, { outside: 0, short: 1, value: 900 })).toBe(true)
  })
  it("asks for more than a thousandth more where the same is missing", () => {
    expect(stronger(from, { outside: 0, short: 2, value: 1000.9 })).toBe(false)
    expect(stronger(from, { outside: 0, short: 2, value: 1001.1 })).toBe(true)
  })
  it("never leaves the ranges the player set, and comes into them whatever it costs", () => {
    expect(stronger(from, { outside: 1, short: 0, value: 2000 })).toBe(false)
    expect(stronger({ ...from, outside: 1 }, { outside: 0, short: 2, value: 900 })).toBe(true)
  })
})

describe("seedsOf", () => {
  const worn = five("CrimsonWitchOfFlames", { location: "HuTao", substats: crit(3.5, 7) })
  const open = (slot: SlotKey, setKey: string, more: Partial<Artifact> = {}) =>
    piece(slot, setKey, { level: 0, substats: FOUR, ...more })

  it("tries the unworn five-star pieces of the slot, with the build's main stats", () => {
    const good = open("sands", "CrimsonWitchOfFlames")
    const artifacts = [
      ...worn,
      good,
      open("sands", "CrimsonWitchOfFlames", { mainStatKey: "def_" }),
      open("sands", "CrimsonWitchOfFlames", { rarity: 4 }),
      open("sands", "CrimsonWitchOfFlames", { location: "Furina" }),
      open("sands", "CrimsonWitchOfFlames", { level: 20 }),
    ]
    const mains = { sands: ["atk_"], goblet: [], circlet: [] }
    const seeds = found(artifacts, gearWith({ mains }))
    expect(slotOf(seeds, "sands").seeds).toHaveLength(1)
    expect(chanceOf(seeds, good)).toBeGreaterThan(0.5)
    expect(slotOf(seeds, "sands").seeds[0]?.gain?.by).toBeGreaterThan(0)
  })

  it("never breaks up the build's sets the five make", () => {
    const four = worn.filter(({ slotKey }) => slotKey !== "flower")
    const flower = piece("flower", "GladiatorsFinale", {
      location: "HuTao",
      substats: crit(7, 14),
    })
    const off = open("sands", "GladiatorsFinale")
    const free = open("flower", "GladiatorsFinale")
    const gear = gearWith({ sets: ["CrimsonWitchOfFlames"] })
    const seeds = found([...four, flower, off, free], gear)
    expect(chanceOf(seeds, off)).toBe(0)
    expect(chanceOf(seeds, free)).toBeGreaterThan(0)
  })

  it("comes to the same chances each time", () => {
    const close = SLOTS.map(slot =>
      open(slot, "CrimsonWitchOfFlames", { substats: crit(2.7, 5.4) }),
    )
    const strong = five("CrimsonWitchOfFlames", { location: "HuTao", substats: crit(9, 18) })
    const [first, second] = [found([...strong, ...close]), found([...strong, ...close])]
    const chances = close.map(each => chanceOf(first, each))
    expect(chances.some(chance => chance > 0 && chance < 1)).toBe(true)
    expect(close.map(each => chanceOf(second, each))).toEqual(chances)
  })

  it("sets a piece still to be levelled against as levelling leaves it on average", () => {
    const flower = open("flower", "CrimsonWitchOfFlames", { level: 4, location: "HuTao" })
    const rest = worn.filter(({ slotKey }) => slotKey !== "flower")
    const other = open("flower", "CrimsonWitchOfFlames", { substats: FOUR.slice(0, 3) })
    const seeds = found([flower, ...rest, other])
    const slot = slotOf(seeds, "flower")
    expect(slot.current).toBe(flower)
    const gain = slot.seeds.find(({ artifact }) => artifact === other)?.gain?.by ?? 0
    const bearer = { character: hero("HuTao"), weapon: undefined, worn: [flower, ...rest] }
    const judge = judgeOf({ ...bearer, expected: false }, goalOf(hero("HuTao"), undefined))
    if (!judge) throw new Error("no judge")
    const now = readPieces(judge, [flower, ...rest])
    const average = readPieces(judge, [averagePiece(flower), ...rest])
    // Against the piece as it is, even an average outcome would gain this much more.
    expect(changeBy(now, average)).toBeGreaterThan(gain)
    expect(chanceOf(seeds, other)).toBeLessThan(0.7)
  })

  it("has something to compare with for a character that wears nothing", () => {
    const spare = five("CrimsonWitchOfFlames", { substats: crit(3.5, 7) })
    const seed = open("circlet", "CrimsonWitchOfFlames")
    const seeds = found([...spare, seed])
    expect(seeds.five).toHaveLength(5)
    expect(chanceOf(seeds, seed)).toBeGreaterThan(0)
  })

  it("compares nothing without five pieces", () => {
    const seeds = found([...worn.slice(1), open("sands", "CrimsonWitchOfFlames")])
    expect(seeds.slots).toEqual([])
  })

  it("tells of the Energy Recharge made up where it is short of what is needed", () => {
    const build = BUNDLED_PRESETS.byCharacter.Xiangling?.[0]
    if (!build?.erFloor) throw new Error("no default Energy Recharge")
    const mainOf = (slot: SlotKey) =>
      slot === "flower" || slot === "plume" ? MAINS[slot] : (build.mains[slot][0] ?? "")
    const pieces = SLOTS.map(slot =>
      piece(slot, build.set, {
        location: "Xiangling",
        mainStatKey: mainOf(slot),
        substats: crit(3.5, 7),
      }),
    )
    const seed = open("flower", build.set, {
      substats: crit(2.7, 5.4),
      unactivatedSubstats: [{ key: "enerRech_", value: 6.5 }],
    })
    const own = { characters: [hero("Xiangling")], weapons: [], artifacts: [...pieces, seed] }
    const seeds = seedsOf(own, EMPTY_GEAR, "Xiangling")
    const flowers = seeds?.slots.find(({ slot }) => slot === "flower")?.seeds
    expect(flowers?.[0]?.gain?.recharge).toBeGreaterThan(4)
  })

  it("tells of pieces that do more only together", () => {
    const strong = five("BloodstainedChivalry", { location: "HuTao", substats: crit(9.5, 19) })
    const weak = [{ key: "critRate_", value: 3.1 }, ...FOUR.slice(1)]
    const set = SLOTS.slice(0, 4).map(slot =>
      open(slot, "CrimsonWitchOfFlames", { substats: weak }),
    )
    const seeds = found([...strong, ...set])
    const along = seeds.slots.flatMap(slot => slot.seeds).filter(seed => seed.together)
    expect(along.map(seed => seed.artifact)).toEqual(set)
    expect(along[0]?.together?.by).toBeGreaterThan(0)
  })

  it("is the same after going through the worker", () => {
    const artifacts = [...worn, open("sands", "CrimsonWitchOfFlames")]
    const seeds = found(artifacts)
    expect(unpackSeeds(packSeeds(seeds, artifacts), artifacts)).toEqual(seeds)
  })
})

describe("seedList", () => {
  const seed = (level: number, chance: number, more: Partial<Seed> = {}): Seed => ({
    artifact: piece("flower", "CrimsonWitchOfFlames", { level }),
    chance,
    ...(chance > 0 && { gain: { by: 1 } }),
    ...more,
  })
  const slot = (seeds: Seed[]): SeedSlot => ({
    slot: "flower",
    current: piece("flower", "CrimsonWitchOfFlames"),
    seeds,
  })

  it("lists Energy Recharge first, then by chance and gain, then what goes along", () => {
    const small = seed(0, 0.5)
    const large = seed(0, 0.2, { gain: { by: 5 } })
    const recharge = seed(0, 0.1, { gain: { by: -2, recharge: 6 } })
    const along = seed(0, 0.01, { together: { by: 3 } })
    const { seeds, below } = seedList(slot([along, small, seed(0, 0.04), large, recharge]), 0.05)
    expect(seeds).toEqual([recharge, large, small, along])
    expect(below).toBe(1)
  })

  it("tells to stop at the two levelled furthest, never at an elixir's or one that goes along", () => {
    const elixir = seed(16, 0)
    elixir.artifact.elixirCrafted = true
    const [low, mid, high] = [seed(4, 0), seed(8, 0.04), seed(12, 0)]
    const seeds = slot([low, elixir, mid, seed(16, 0, { together: { by: 1 } }), high, seed(0, 0)])
    expect(seedList(seeds, 0.05).stopped).toEqual([high, mid])
    expect(seedList(seeds, 0.02).stopped).toEqual([high, low])
  })

  it("counts those worth levelling", () => {
    const slots = [slot([seed(0, 0.5), seed(0, 0.03)]), slot([seed(0, 0, { together: { by: 1 } })])]
    expect(seedCount({ by: ANY, kind: "damage", five: [], slots }, 0.05)).toBe(2)
    expect(seedCount({ by: ANY, kind: "damage", five: [], slots }, 0.02)).toBe(3)
  })
})
