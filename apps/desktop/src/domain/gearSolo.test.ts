// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { ANY, EMPTY_GEAR, type GearBuild, type GearData, goalOf } from "./gear"
import { judgeOf, readPieces } from "./gearJudge"
import { aheadAlone, packSolo, type SoloGear, type SoloMark, unpackSolo } from "./gearSolo"
import { soloGear, soloMarks } from "./gearSoloSearch"
import { changeBy, groupOf, swaps } from "./gearTeam"
import { teamGear } from "./gearTeamSearch"
import { type Artifact, type Character, SLOTS, type Substat } from "./good"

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
const five = (setKey: string, substats: Substat[], location = ""): Artifact[] =>
  SLOTS.map(slotKey => ({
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
  }))
const crit = (rate: number, damage: number) => [
  { key: "critRate_", value: rate },
  { key: "critDMG_", value: damage },
]
const LOW = [{ key: "critRate_", value: 5 }]
const HIGH = crit(10, 20)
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
const buildOf = (more: Partial<GearBuild>): GearBuild => ({
  id: "b",
  name: "",
  sets: [],
  mains: { sands: [], goblet: [], circlet: [] },
  ...more,
})
const OWN = { lend: false, expected: false }
const LEND = { lend: true, expected: false }

function known(solo: SoloGear | undefined) {
  if (!solo?.member.next) throw new Error("no suggestion")
  return { ...solo, next: solo.member.next, now: solo.member.now }
}
const picksOf = (solo: SoloGear | undefined) => solo?.member.picks?.map(pick => pick.artifact)

describe("soloGear", () => {
  it("does not look at the tiers or at what the others pick", () => {
    const spare = five("BloodstainedChivalry", HIGH)
    const pieces = [
      ...five("GladiatorsFinale", LOW, "Arlecchino"),
      ...five("NoblesseOblige", LOW, "HuTao"),
      ...spare,
    ]
    for (const tiers of [[], [["Arlecchino"]], [["HuTao"]]]) {
      const data = gear({ tiers })
      expect(picksOf(soloGear(account(pieces), data, "Arlecchino", OWN))).toEqual(spare)
      expect(picksOf(soloGear(account(pieces), data, "HuTao", OWN))).toEqual(spare)
    }
  })

  it("takes pieces others wear only when allowed, and never those of a kept character", () => {
    const hers = five("NoblesseOblige", HIGH, "HuTao")
    const furinas = five("BloodstainedChivalry", crit(8, 16), "Furina")
    const pieces = account([...five("GladiatorsFinale", LOW, "Arlecchino"), ...hers, ...furinas])
    const own = soloGear(pieces, gear(), "Arlecchino", OWN)
    expect(own && swaps(own.member)).toEqual([])
    expect(picksOf(soloGear(pieces, gear(), "Arlecchino", LEND))).toEqual(hers)
    const kept = soloGear(pieces, gear({ kept: ["HuTao"] }), "Arlecchino", LEND)
    expect(picksOf(kept)).toEqual(furinas)
    const seen = kept?.slots.flatMap(slot => slot.candidates.map(each => each.artifact)) ?? []
    expect(seen.some(artifact => hers.includes(artifact))).toBe(false)
  })

  it("gears a character that wears nothing and is in no tier", () => {
    const spare = five("GladiatorsFinale", HIGH)
    const solo = soloGear(account(spare), gear(), "HuTao", OWN)
    expect(picksOf(solo)).toEqual(spare)
    expect(solo && groupOf(solo.member)).toBe("change")
  })

  it("gears a kept character all the same", () => {
    const spare = five("BloodstainedChivalry", HIGH)
    const pieces = [...five("NoblesseOblige", LOW, "HuTao"), ...spare]
    const solo = soloGear(account(pieces), gear({ kept: ["HuTao"] }), "HuTao", OWN)
    expect(solo?.member.kept).toBe(true)
    expect(picksOf(solo)).toEqual(spare)
  })

  it("reads the piece suggested among the candidates as the result", () => {
    const pieces = [
      ...five("NoblesseOblige", LOW, "HuTao"),
      ...five("BloodstainedChivalry", HIGH),
      ...five("GladiatorsFinale", crit(3, 30)),
    ]
    const { member, slots, next } = known(soloGear(account(pieces), gear(), "HuTao", OWN))
    for (const { slot, candidates } of slots) {
      const best = member.picks?.find(pick => pick.artifact.slotKey === slot)?.artifact
      expect(candidates.find(each => each.artifact === best)?.reading).toEqual(next)
      expect(candidates.some(each => each.artifact.location === "HuTao")).toBe(true)
    }
  })

  it("reads the pieces tried, and the other slots with them", () => {
    const worn = five("NoblesseOblige", LOW, "HuTao")
    const best = five("BloodstainedChivalry", HIGH)
    const pieces = account([...worn, ...best])
    const tries = [worn[2], worn[4]].filter(piece => piece !== undefined)
    const solo = known(soloGear(pieces, gear(), "HuTao", OWN, tries))
    const tried = SLOTS.map((_, i) => (i === 2 || i === 4 ? worn[i] : best[i]))
    const wearing = tried.filter(piece => piece !== undefined)
    expect(solo.tried?.picks.map(pick => pick.artifact)).toEqual(wearing)
    const bearer = { character: hero("HuTao"), weapon: undefined, worn, expected: false }
    const judge = judgeOf(bearer, goalOf(hero("HuTao"), undefined))
    const direct = judge && readPieces(judge, wearing)
    expect(solo.tried?.next.value).toBe(direct?.value)
    expect(solo.tried?.next.stats).toEqual(direct?.stats)
    // What is suggested stays the same, and the flower's own candidate is read with those tried.
    expect(picksOf(solo)).toEqual(best)
    const flower = solo.slots[0]?.candidates.find(each => each.artifact === best[0])
    expect(flower?.reading.value).toBe(direct?.value)
  })

  it("tells the candidates that do not go with the build apart", () => {
    // The sands worn have another main stat; the bag holds one of the set with the build's.
    const set = five("CrimsonWitchOfFlames", LOW, "HuTao").map(piece =>
      piece.slotKey === "sands" ? { ...piece, mainStatKey: "def_" } : piece,
    )
    const sands = five("CrimsonWitchOfFlames", HIGH)[2]
    const [flower, plume] = five("GladiatorsFinale", crit(15, 60))
    if (!sands || !flower || !plume) throw new Error("no pieces")
    const build = buildOf({
      sets: ["CrimsonWitchOfFlames"],
      mains: { sands: ["atk_"], goblet: [], circlet: [] },
    })
    const pieces = account([...set, sands, flower, plume])
    const data = gear({ picked: {}, builds: { HuTao: [build] } })
    const solo = known(soloGear(pieces, data, "HuTao", OWN))
    // The one piece of another set is taken; a second would break the four up.
    const free = picksOf(solo)?.find(piece => piece.setKey === "GladiatorsFinale")
    const last = free === flower ? plume : flower
    const slot = solo.slots.find(each => each.slot === last.slotKey)
    expect(slot?.candidates.find(each => each.artifact === last)).toMatchObject({
      offSet: true,
      fits: false,
    })
    const [first, worn] = solo.slots[2]?.candidates ?? []
    expect(first).toMatchObject({ artifact: sands, offMain: false, fits: true })
    expect(worn).toMatchObject({ artifact: set[2], offMain: true, fits: false })
  })

  it("has nothing to set beside a goblet it cannot rate", () => {
    const worn = five("GladiatorsFinale", LOW, "HuTao").map(piece =>
      piece.slotKey === "goblet" ? { ...piece, mainStatKey: "cryo_dmg_" } : piece,
    )
    const pieces = account([...worn, ...five("GladiatorsFinale", HIGH)])
    const slots = (goblet: string[]) => {
      const build = buildOf({ mains: { sands: [], goblet, circlet: [] } })
      const data = gear({ picked: {}, builds: { HuTao: [build] } })
      return soloGear(pieces, data, "HuTao", OWN)?.slots.map(({ slot }) => slot)
    }
    expect(slots(["pyro_dmg_"])).toEqual([...SLOTS])
    expect(slots(["pyro_dmg_", "cryo_dmg_"])).toEqual(SLOTS.filter(slot => slot !== "goblet"))
  })

  it("tells how much more pieces others wear would do, as the suggestion with them does", () => {
    const pieces = account([
      ...five("GladiatorsFinale", LOW, "Arlecchino"),
      ...five("NoblesseOblige", HIGH, "HuTao"),
    ])
    const own = soloGear(pieces, gear(), "Arlecchino", OWN)
    const lent = known(soloGear(pieces, gear(), "Arlecchino", LEND))
    expect(own?.lent).toBeGreaterThan(0.5)
    expect(own?.lent).toBe(changeBy(lent.now, lent.next))
    expect(lent.lent).toBeUndefined()
    expect(soloGear(pieces, gear({ kept: ["HuTao"] }), "Arlecchino", OWN)?.lent).toBeUndefined()
  })

  it("comes back from the worker with the account's own pieces", () => {
    const pieces = [...five("GladiatorsFinale", LOW, "HuTao"), ...five("NoblesseOblige", HIGH)]
    const solo = known(soloGear(account(pieces), gear(), "HuTao", OWN, pieces.slice(0, 1)))
    const back = unpackSolo(structuredClone(packSolo(solo, pieces)), pieces)
    expect(back).toEqual(solo)
    const artifacts = back.slots.flatMap(slot => slot.candidates.map(each => each.artifact))
    expect(artifacts.every(artifact => pieces.includes(artifact))).toBe(true)
  })
})

describe("soloMarks", () => {
  it("says of each character what it is geared to alone", () => {
    const pieces = account([
      ...five("GladiatorsFinale", LOW, "Arlecchino"),
      ...five("NoblesseOblige", crit(30, 60), "HuTao"),
      ...five("BloodstainedChivalry", HIGH),
    ])
    const marks = soloMarks(pieces, gear(), ["Arlecchino", "HuTao"], OWN)
    expect(Object.keys(marks)).toEqual(["Arlecchino", "HuTao"])
    const { now, next } = known(soloGear(pieces, gear(), "Arlecchino", OWN))
    expect(marks.Arlecchino).toMatchObject({ group: "change", by: changeBy(now, next) })
    expect(marks.HuTao?.group).toBe("stay")
  })
})

describe("useful", () => {
  it("knows the stats that count for what each character is geared by", () => {
    const pieces = five("GladiatorsFinale", HIGH, "HuTao")
    const [member] = teamGear(account(pieces), gear(), {
      fromOthers: false,
      expected: false,
    }).members
    expect(member?.useful).toEqual(expect.arrayContaining(["atk", "critRate_", "critDMG_"]))
    expect(member?.useful).not.toContain("def")
    expect(member?.useful).not.toContain("heal_")
  })
})

describe("aheadAlone", () => {
  const team = () => {
    const spare = five("BloodstainedChivalry", HIGH)
    const pieces = [...five("GladiatorsFinale", LOW, "Arlecchino"), ...spare]
    const [member] = teamGear(account(pieces), gear(), {
      fromOthers: false,
      expected: false,
    }).members
    if (!member?.next) throw new Error("no suggestion")
    return { member, next: member.next }
  }
  const alone = ({ value, short, kind, entry }: SoloMark["next"], times: number): SoloMark => ({
    group: "change",
    next: { value: value * times, short, kind, entry },
    improves: true,
  })

  it("tells how much more a character does alone once it shows", () => {
    const { member, next } = team()
    expect(aheadAlone(member, alone(next, 1.1), false)).toBeCloseTo(10)
    expect(aheadAlone(member, alone(next, 1.004), false)).toBeUndefined()
    // Against the pieces worn where they stay.
    const than = (next.value * 1.004) / member.now.value
    expect(aheadAlone(member, alone(next, 1.004), true)).toBeCloseTo((than - 1) * 100)
    expect(aheadAlone({ ...member, kept: true }, alone(next, 1.1), true)).toBeUndefined()
  })

  it("does not compare numbers that stand for different things", () => {
    const { member, next } = team()
    const lacking = { ...member, now: { ...member.now, short: 5 }, next: { ...next, short: 5 } }
    expect(aheadAlone(lacking, alone(next, 1.1), false)).toBeUndefined()
    const weighed = { ...member, next: { ...next, kind: "weights" as const } }
    expect(aheadAlone(weighed, alone(weighed.next, 1.1), false)).toBeUndefined()
    // Among the others another build stood in, which goes by another entry.
    const other = alone({ ...next, entry: "another" }, 1.1)
    expect(aheadAlone(member, other, false)).toBeUndefined()
  })
})
