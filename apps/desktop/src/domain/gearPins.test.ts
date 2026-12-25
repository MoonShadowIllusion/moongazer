// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { ANY, EMPTY_GEAR, type GearBuild, type GearData, parseGear } from "./gear"
import { heldPins, idlePins, type Pins, pinnedPiece, withoutPin, withPin } from "./gearPins"
import { soloGear, soloMarks } from "./gearSoloSearch"
import { groupOf, lineUp, swaps } from "./gearTeam"
import { teamGear } from "./gearTeamSearch"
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
const piece = (
  setKey: string,
  slotKey: SlotKey,
  substats: Substat[],
  location = "",
  more: Partial<Artifact> = {},
): Artifact => ({
  setKey,
  slotKey,
  level: 20,
  rarity: 5,
  mainStatKey: MAINS[slotKey],
  location,
  lock: false,
  substats,
  unactivatedSubstats: [],
  astralMark: false,
  elixirCrafted: false,
  ...more,
})
const five = (setKey: string, substats: Substat[], location = "") =>
  SLOTS.map(slotKey => piece(setKey, slotKey, substats, location))
const LOW = [{ key: "critRate_", value: 5 }]
const POOR = [{ key: "def", value: 16 }]
const HIGH = [
  { key: "critRate_", value: 10 },
  { key: "critDMG_", value: 20 },
]
const account = (artifacts: Artifact[]) => ({
  characters: [hero("Arlecchino"), hero("HuTao"), hero("Furina")],
  weapons: [],
  artifacts,
})
const gear = (more: Partial<GearData> = {}): GearData => ({
  ...EMPTY_GEAR,
  picked: { Arlecchino: ANY, HuTao: ANY, Furina: ANY },
  ...more,
})
const buildOf = (sets: string[], more: Partial<GearBuild> = {}): GearBuild => ({
  id: "b",
  name: "",
  sets,
  mains: { sands: [], goblet: [], circlet: [] },
  ...more,
})
/** The pins with each piece on the character named, one after another. */
const pin = (artifacts: Artifact[], ...pairs: [string, Artifact][]) =>
  pairs.reduce<Pins>((pins, [key, each]) => withPin(pins, artifacts, key, each), {})
const OWN = { fromOthers: false, expected: false }
const ALL = { fromOthers: true, expected: false }
const ALONE = { lend: false, expected: false }

describe("the piece a pin is for", () => {
  const plain = piece("GladiatorsFinale", "flower", LOW)
  const at = (pins: Pins, artifacts: Artifact[]) => pinnedPiece(pins, "HuTao", "flower", artifacts)

  it("goes by the game's id where the account has them", () => {
    const own = { ...plain, guid: "1" }
    const pins = pin([own], ["HuTao", own])
    const grown = { ...own, level: 20, substats: HIGH }
    expect(at(pins, [{ ...plain, guid: "2" }, grown])).toBe(grown)
    // One just like it is not the one pinned.
    expect(at(pins, [{ ...plain, guid: "2" }])).toBeUndefined()
    expect(at(pins, [plain])).toBe(plain)
  })

  it("goes by what it looks like in a file, levelled since or not", () => {
    const low = { ...plain, level: 0, substats: [], unactivatedSubstats: LOW }
    const pins = pin([low], ["HuTao", low])
    const levelled = { ...plain, level: 16 }
    const top = { ...plain }
    expect(at(pins, [top, levelled])).toBe(levelled)
    expect(at(pins, [{ ...plain, substats: POOR }])).toBeUndefined()
    expect(at(pins, [{ ...plain, mainStatKey: "atk" }])).toBeUndefined()
    const later = pin([top], ["HuTao", top])
    expect(at(later, [levelled])).toBeUndefined()
  })

  it("is the same for every Traveler", () => {
    const pins = pin([plain], ["TravelerAnemo", plain])
    expect(Object.keys(pins)).toEqual(["Traveler"])
    expect(pinnedPiece(pins, "TravelerGeo", "flower", [plain])).toBe(plain)
  })
})

describe("pins", () => {
  const flower = piece("GladiatorsFinale", "flower", LOW)
  const plume = piece("GladiatorsFinale", "plume", LOW)

  it("are for one character each: the last one pinned to", () => {
    const pins = pin([flower, plume], ["HuTao", flower], ["HuTao", plume], ["Furina", flower])
    expect(pinnedPiece(pins, "HuTao", "flower", [flower])).toBeUndefined()
    expect(pinnedPiece(pins, "HuTao", "plume", [plume])).toBe(plume)
    expect(pinnedPiece(pins, "Furina", "flower", [flower])).toBe(flower)
    // Saved twice all the same, the first holds.
    const twice = { HuTao: pins.Furina ?? {}, Furina: pins.Furina ?? {} }
    expect([...heldPins({ pins: twice, kept: [] }, account([flower])).keys()]).toEqual(["HuTao"])
  })

  it("are for two pieces just alike where two characters have one each", () => {
    const [one, other] = [
      piece("GladiatorsFinale", "flower", LOW),
      piece("GladiatorsFinale", "flower", LOW),
    ]
    const pieces = [one, other]
    const pins = pin(pieces, ["HuTao", one], ["Furina", other])
    expect(pinnedPiece(pins, "HuTao", "flower", pieces)).toBe(one)
    expect(pinnedPiece(pins, "Furina", "flower", pieces)).toBe(other)
    expect(idlePins({ pins, kept: [] }, account(pieces), "Furina")).toEqual([])
    // With only one of them left, the pin without a piece says so.
    expect(idlePins({ pins, kept: [] }, account([one]), "Furina")).toEqual([{ slot: "flower" }])
  })

  it("go by the first Traveler for whether they are kept", () => {
    const flower = piece("GladiatorsFinale", "flower", LOW, "HuTao")
    const characters = [hero("TravelerPyro"), hero("TravelerAnemo"), hero("HuTao")]
    const source = { ...account([flower]), characters }
    const pins = pin([flower], ["TravelerPyro", flower])
    expect(idlePins({ pins, kept: ["TravelerAnemo"] }, source, "TravelerPyro")).toEqual([])
    expect(idlePins({ pins, kept: ["TravelerPyro"] }, source, "TravelerPyro")).toEqual([
      { slot: "flower", keptBy: "Traveler" },
    ])
  })

  it("are taken off by slot, or all at once", () => {
    const pins = pin([flower, plume], ["HuTao", flower], ["HuTao", plume])
    expect(Object.keys(withoutPin(pins, "HuTao", "flower").HuTao ?? {})).toEqual(["plume"])
    expect(withoutPin(withoutPin(pins, "HuTao", "flower"), "HuTao", "plume")).toEqual({})
    expect(withoutPin(pins, "HuTao")).toEqual({})
  })

  it("are read back as saved, without what is malformed", () => {
    const pins = pin([flower], ["HuTao", { ...flower, guid: "7" }])
    expect(parseGear(JSON.parse(JSON.stringify({ pins }))).pins).toEqual(pins)
    expect(parseGear({ builds: {} }).pins).toEqual({})
    const broken = { HuTao: { flower: { setKey: "A" }, wings: pins.HuTao?.flower }, Furina: 3 }
    expect(parseGear({ pins: broken }).pins).toEqual({})
  })

  it("give way to a character kept as it is, and say so", () => {
    const hers = piece("GladiatorsFinale", "flower", LOW, "Furina")
    const all = account([hers, plume])
    const pins = pin(all.artifacts, ["HuTao", hers], ["HuTao", plume])
    const idle = (kept: string[], from = all) => idlePins({ pins, kept }, from, "HuTao")
    expect(idle([])).toEqual([])
    expect(idle(["Furina"])).toEqual([{ slot: "flower", keptBy: "Furina" }])
    expect(heldPins({ pins, kept: ["Furina"] }, all).get("HuTao")).toEqual([plume])
    // Kept itself, it leaves others theirs, while what no one wears waits for it.
    expect(idle(["HuTao"])).toEqual([
      { slot: "flower", keptBy: "HuTao" },
      { slot: "plume", keptBy: "HuTao" },
    ])
    expect(heldPins({ pins, kept: ["HuTao"] }, all).get("HuTao")).toEqual([plume])
    expect(idle([], account([plume]))).toEqual([{ slot: "flower" }])
  })
})

describe("gearing one character with a pin", () => {
  const worn = five("NoblesseOblige", LOW, "HuTao")
  const best = five("BloodstainedChivalry", HIGH)
  const poor = piece("GladiatorsFinale", "sands", POOR, "", { mainStatKey: "def_" })
  const all = account([...worn, ...best, poor])
  const solo = (more: Partial<GearData>, from = all) => {
    const found = soloGear(from, gear(more), "HuTao", ALONE)
    if (!found) throw new Error("not geared")
    return { ...found, picks: found.member.picks?.map(({ artifact }) => artifact) }
  }

  it("picks the other slots around it, whatever its main stat", () => {
    const { member, picks, slots } = solo({ pins: pin(all.artifacts, ["HuTao", poor]) })
    expect(picks).toEqual(best.with(2, poor))
    expect(member.pins).toEqual(["sands"])
    // What else could go in its slot is still there to compare.
    expect(slots[2]?.candidates.some(({ artifact }) => artifact === best[2])).toBe(true)
  })

  it("puts it on even when that is all there is to change, for less", () => {
    const few = account([...worn, poor])
    const { member, picks } = solo({ pins: pin(few.artifacts, ["HuTao", poor]) }, few)
    expect(picks).toEqual(worn.with(2, poor))
    expect(groupOf(member)).toBe("change")
    expect(member.pinned?.value).toBeLessThan(member.now.value)
    expect(member.next?.value).toBe(member.pinned?.value)
  })

  it("changes nothing for a pinned piece already worn", () => {
    const [flower] = worn
    if (!flower) throw new Error("no piece")
    const few = account([...worn, poor])
    const { member } = solo({ pins: pin(few.artifacts, ["HuTao", flower]) }, few)
    expect(groupOf(member)).toBe("stay")
    expect(member.pinned).toBeUndefined()
  })

  it("takes it off another, but not one pinned to another", () => {
    const hers = five("GladiatorsFinale", HIGH, "Furina")
    const from = account([...worn, ...best, ...hers])
    const [flower] = hers
    const [free] = best
    if (!flower || !free) throw new Error("no piece")
    const pins = pin(from.artifacts, ["HuTao", flower])
    expect(solo({ pins }, from).picks).toEqual(best.with(0, flower))
    const others = pin(from.artifacts, ["Furina", free])
    expect(solo({ pins: others }, from).picks?.includes(free)).toBe(false)
    expect(soloMarks(from, gear({ pins }), ["HuTao"], ALONE).HuTao?.group).toBe("change")
  })

  it("tells when only the pins keep it from the build's sets", () => {
    const set = five("CrimsonWitchOfFlames", HIGH).slice(0, 4)
    const flower = piece("GladiatorsFinale", "flower", POOR)
    const from = account([...worn, ...set, flower])
    const builds = { HuTao: [buildOf(["CrimsonWitchOfFlames"])] }
    const pins = pin(from.artifacts, ["HuTao", flower])
    expect(solo({ picked: {}, builds }, from).member).toMatchObject({ short: false })
    const held = solo({ picked: {}, builds, pins }, from)
    expect(held.member).toMatchObject({ short: true, blocked: true })
    expect(held.picks).toContain(flower)
    // Out of reach anyway, they are not to blame.
    const other = { HuTao: [buildOf(["ThunderingFury"])] }
    expect(solo({ picked: {}, builds: other, pins }, from).member).toMatchObject({
      short: true,
      blocked: false,
    })
  })

  it("tells when only the pins keep it from a range", () => {
    const builds = { HuTao: [buildOf([], { limits: { critDMG_: { min: 185 } } })] }
    const pins = pin(all.artifacts, ["HuTao", poor])
    expect(solo({ picked: {}, builds }).member.closest).toBeUndefined()
    const held = solo({ picked: {}, builds, pins })
    expect(held.member.closest).toBeDefined()
    expect(held.member.blocked).toBe(true)
    // The rest stays, the pinned piece goes on.
    expect(held.picks).toEqual(worn.with(2, poor))
  })
})

describe("gearing everyone with pins", () => {
  const tiers = [["Arlecchino", "HuTao"]]
  const ofTeam = (artifacts: Artifact[], more: Partial<GearData>, options = OWN) => {
    const team = teamGear(account(artifacts), gear({ tiers, ...more }), options)
    const of = (key: string) => {
      const member = team.members.find(({ character }) => character.key === key)
      if (!member) throw new Error("not geared")
      return { member, picks: member.picks?.map(({ artifact }) => artifact) }
    }
    return { team, of }
  }

  it("keeps a piece for whom it is pinned to, though another picks first", () => {
    const spare = five("BloodstainedChivalry", HIGH)
    const [flower] = spare
    if (!flower) throw new Error("no piece")
    const his = five("GladiatorsFinale", LOW, "Arlecchino")
    const all = [...his, ...five("NoblesseOblige", LOW, "HuTao"), ...spare]
    const { team, of } = ofTeam(all, { pins: pin(all, ["HuTao", flower]) })
    expect(of("Arlecchino").picks?.includes(flower)).toBe(false)
    expect(of("HuTao").picks?.[0]).toBe(flower)
    expect(team.givenTo.get(flower)).toBe("HuTao")
  })

  it("takes a pinned piece off another, who picks another in its place", () => {
    const his = five("GladiatorsFinale", HIGH, "Arlecchino")
    const hers = five("NoblesseOblige", LOW, "HuTao")
    const spare = piece("BloodstainedChivalry", "flower", LOW)
    const [flower] = his
    if (!flower) throw new Error("no piece")
    const all = [...his, ...hers, spare]
    const pins = pin(all, ["HuTao", flower])
    for (const options of [OWN, ALL]) {
      const { team, of } = ofTeam(all, { pins }, options)
      expect(of("HuTao").picks?.[0]).toBe(flower)
      expect(of("Arlecchino").picks?.includes(flower)).toBe(false)
      const given = team.members.flatMap(({ picks = [] }) => picks.map(({ artifact }) => artifact))
      expect(new Set(given).size).toBe(given.length)
    }
  })

  it("comes to an end where a character left to choose loses a piece to a pin", () => {
    const limits = { enerRech_: { min: 400 } }
    const his = five("GladiatorsFinale", HIGH, "Arlecchino")
    const [flower] = his
    if (!flower) throw new Error("no piece")
    const all = [...his, ...five("NoblesseOblige", LOW, "HuTao")]
    const { of } = ofTeam(
      all,
      {
        picked: { HuTao: ANY },
        builds: { Arlecchino: [buildOf([], { limits })] },
        pins: pin(all, ["HuTao", flower]),
      },
      ALL,
    )
    expect(of("Arlecchino").member.closest).toBeDefined()
    expect(of("HuTao").picks?.[0]).toBe(flower)
  })

  it("leaves a kept character what it wears, pinned to another or not", () => {
    const his = five("GladiatorsFinale", HIGH, "Arlecchino")
    const [flower] = his
    if (!flower) throw new Error("no piece")
    const all = [...his, ...five("NoblesseOblige", LOW, "HuTao")]
    const { of } = ofTeam(all, { pins: pin(all, ["HuTao", flower]), kept: ["Arlecchino"] }, ALL)
    expect(of("Arlecchino").picks).toEqual(his)
    expect(swaps(of("HuTao").member)).toEqual([])
  })

  it("has a character with a pin take part, though it wears nothing and is in no tier", () => {
    const all = five("BloodstainedChivalry", HIGH)
    const [flower] = all
    if (!flower) throw new Error("no piece")
    const keys = (data: GearData) =>
      lineUp(account(all), data, OWN).members.map(({ character }) => character.key)
    expect(keys(gear())).toEqual([])
    expect(keys(gear({ pins: pin(all, ["Furina", flower]) }))).toEqual(["Furina"])
  })
})
