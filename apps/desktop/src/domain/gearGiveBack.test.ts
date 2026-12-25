// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { ANY, EMPTY_GEAR, type GearBuild, type GearData } from "./gear"
import { withPin } from "./gearPins"
import { teamGear } from "./gearTeamSearch"
import { type Artifact, type Character, SLOTS, type SlotKey, type Substat } from "./good"

const hero = (key: string): Character => ({
  key,
  level: 90,
  ascension: 6,
  constellation: 0,
  talent: { auto: 1, skill: 1, burst: 1 },
})
const MAINS: Record<SlotKey, string> = {
  flower: "hp",
  plume: "atk",
  sands: "atk_",
  goblet: "pyro_dmg_",
  circlet: "critDMG_",
}
const made = (slotKey: SlotKey, stats: Record<string, number>, more: Partial<Artifact> = {}) => ({
  setKey: "GladiatorsFinale",
  slotKey,
  level: 20,
  rarity: 5,
  mainStatKey: MAINS[slotKey],
  location: "",
  lock: false,
  substats: Object.entries(stats).map(([key, value]): Substat => ({ key, value })),
  unactivatedSubstats: [],
  astralMark: false,
  elixirCrafted: false,
  ...more,
})
const LOW = { critRate_: 3 }
/** What each wears, and two good pieces for every slot but the circlet. */
const rest = () => [
  ...SLOTS.map(slot => made(slot, LOW, { location: "Arlecchino" })),
  ...SLOTS.map(slot => made(slot, LOW, { location: "HuTao" })),
  ...SLOTS.filter(slot => slot !== "circlet").flatMap(slot => [
    made(slot, { critRate_: 7 }),
    made(slot, { critRate_: 7 }),
  ]),
]
/** She triggers Vaporize; the one before her has no use for Elemental Mastery. */
const wanted = (more = {}) => made("circlet", { critRate_: 7, critDMG_: 14.1, eleMas: 58, ...more })
const plain = (more: Partial<Artifact> = {}) =>
  made("circlet", { critRate_: 7, critDMG_: 14, def_: 7 }, more)
const gear = (more: Partial<GearData> = {}): GearData => ({
  ...EMPTY_GEAR,
  tiers: [["Arlecchino", "HuTao"]],
  picked: { Arlecchino: ANY, HuTao: ANY },
  ...more,
})
const run = (
  artifacts: Artifact[],
  data: GearData = gear(),
  fromOthers = false,
  keys = ["Arlecchino", "HuTao"],
) => {
  const characters = keys.map(hero)
  const team = teamGear({ characters, weapons: [], artifacts }, data, {
    fromOthers,
    expected: false,
  })
  const circletOf = (key: string) =>
    team.members
      .find(({ character }) => character.key === key)
      ?.picks?.find(({ artifact }) => artifact.slotKey === "circlet")?.artifact
  return { team, first: circletOf("Arlecchino"), second: circletOf("HuTao") }
}

describe("giveBack", () => {
  it("gives a piece the first has next to no use for to the one after it", () => {
    const [good, other] = [wanted(), plain()]
    const { team, first, second } = run([...rest(), good, other])
    expect(second).toBe(good)
    expect(first).toBe(other)
    expect(team.givenTo.get(good)).toBe("HuTao")
    expect(team.givenTo.get(other)).toBe("Arlecchino")
    // The readings are of what each is to wear now.
    const alone = run([...rest(), other], gear({ kept: ["HuTao"] }))
    expect(team.members[0]?.next).toEqual(alone.team.members[0]?.next)
  })

  it("leaves the first what it does more with", () => {
    const [good, other] = [wanted({ critDMG_: 21 }), plain()]
    const { first, second } = run([...rest(), good, other])
    expect(first).toBe(good)
    expect(second).toBe(other)
  })

  it("leaves a pinned piece where it is", () => {
    const [good, other] = [wanted(), plain()]
    const pieces = [...rest(), good, other]
    const { first, second } = run(pieces, gear({ pins: withPin({}, pieces, "Arlecchino", good) }))
    expect(first).toBe(good)
    expect(second).toBe(other)
  })

  it("trades for what the other wears only when that may be taken", () => {
    const [good, hers] = [wanted(), plain({ location: "HuTao" })]
    const pieces = [
      ...rest().filter(({ location, slotKey }) => location !== "HuTao" || slotKey !== "circlet"),
      good,
      hers,
    ]
    const own = run(pieces)
    expect(own.first).toBe(good)
    const all = run(pieces, gear(), true)
    expect(all.first).toBe(hers)
    expect(all.second).toBe(good)
  })

  const build = (sets: string[], goblet: string[] = []): GearBuild => ({
    id: "b",
    name: "",
    sets,
    mains: { sands: [], goblet, circlet: [] },
  })
  const by = (of: GearBuild) =>
    gear({ picked: { Arlecchino: "b", HuTao: ANY }, builds: { Arlecchino: [of] } })

  it("keeps the sets of a build", () => {
    // Neither set adds anything to the numbers, so that only the build asks for it.
    const setKey = "MaidenBeloved"
    const [good, other] = [{ ...wanted(), setKey }, plain({ setKey: "Scholar" })]
    const goblets = [0, 1].map(() => made("goblet", { critRate_: 7 }, { setKey: "Scholar" }))
    const pieces = [
      ...rest()
        .filter(({ slotKey, location }) => slotKey !== "goblet" || location !== "")
        .map(piece => ({ ...piece, setKey })),
      ...goblets,
      good,
      other,
    ]
    expect(run(pieces, by(build([]))).first).toBe(other)
    expect(run(pieces, by(build([setKey]))).first).toBe(good)
  })

  it("keeps the main stats of a build", () => {
    // Neither main stat does anything for them.
    const good = made("goblet", { critRate_: 7, eleMas: 58 }, { mainStatKey: "hydro_dmg_" })
    const other = made("goblet", { critRate_: 7 }, { mainStatKey: "geo_dmg_" })
    const pieces = [...rest().filter(({ slotKey }) => slotKey !== "goblet"), good, other]
    const goblets = (mains: string[]) =>
      run(pieces, by(build([], mains))).team.members.map(
        ({ picks }) => picks?.find(({ artifact }) => artifact.slotKey === "goblet")?.artifact,
      )
    expect(goblets([])).toEqual([other, good])
    expect(goblets(["hydro_dmg_"])).toEqual([good, other])
  })

  it("leaves no piece unused that was taken off another", () => {
    // The first does better with one still free than with that, which the second had taken.
    const good = wanted()
    const taken = made(
      "circlet",
      { critRate_: 7, critDMG_: 13.9, eleMas: 30 },
      { location: "Furina" },
    )
    const pieces = [...rest(), good, plain(), plain(), taken]
    const data = gear({
      tiers: [["Arlecchino", "HuTao", "Furina"]],
      picked: { Arlecchino: ANY, HuTao: ANY, Furina: ANY },
    })
    const { team, first, second } = run(pieces, data, true, ["Arlecchino", "HuTao", "Furina"])
    expect(second).toBe(good)
    expect(first).toBe(taken)
    expect(team.givenTo.get(taken)).toBe("Arlecchino")
  })

  it("comes to an end where the number is 0 with any piece", () => {
    const build = {
      id: "z",
      name: "",
      sets: [],
      mains: { sands: [], goblet: [], circlet: [] },
      entry: "\u540e\u53f0\u961f\u53cbE\u4f24\u5bb3\u63d0\u5347\u503c",
    }
    const keys = ["Arlecchino", "Sigewinne"]
    const flower = made("flower", { def_: 5 }, { setKey: "Scholar" })
    const pieces = [
      ...rest().map(piece =>
        piece.location === "HuTao" ? { ...piece, location: "Sigewinne" } : piece,
      ),
      flower,
      wanted(),
      plain(),
      plain(),
    ]
    const data = gear({
      tiers: [keys],
      picked: { Arlecchino: ANY },
      builds: { Sigewinne: [build] },
      pins: withPin({}, pieces, "Sigewinne", flower),
    })
    const { team } = run(pieces, data, false, keys)
    expect(team.members[1]?.now.value).toBe(0)
    expect(team.givenTo.get(flower)).toBe("Sigewinne")
  })

  it("keeps the Energy Recharge of both", () => {
    const [good, other] = [wanted({ enerRech_: 11 }), plain()]
    const limits = { enerRech_: { min: 110 } }
    const pieces = [...rest(), good, other]
    expect(run(pieces, by(build([]))).first).toBe(other)
    expect(run(pieces, by({ ...build([]), limits })).first).toBe(good)
  })
})
