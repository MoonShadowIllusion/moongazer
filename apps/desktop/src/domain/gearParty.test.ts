// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { ANY, CURRENT, EMPTY_GEAR, type GearData } from "./gear"
import { type Loss, partyGear, pickedOrder, type Tried } from "./gearParty"
import { withPin } from "./gearPins"
import { groupOf, losesPieces } from "./gearTeam"
import { type Artifact, type Character, SLOTS, type SlotKey, type Substat } from "./good"

const loss = (by?: number, more: Partial<Loss> = {}): Loss => ({
  ...(by !== undefined && { by }),
  recharge: 0,
  rolls: 0,
  broken: false,
  ...more,
})
/** An order by initials, and what it costs them. */
const tried = (order: string, losses: Record<string, Loss>): Tried => ({
  order: [...order],
  losses,
})
const orderOf = (all: Tried[]) => pickedOrder(all, "M").picked?.order.join("")

describe("pickedOrder", () => {
  it("lets the main one lose up to 3% for the others", () => {
    const first = tried("MAB", { M: loss(0), A: loss(9), B: loss(4) })
    expect(orderOf([first, tried("AMB", { M: loss(3), A: loss(0), B: loss(4) })])).toBe("AMB")
    expect(orderOf([first, tried("AMB", { M: loss(3.1), A: loss(0), B: loss(0) })])).toBe("MAB")
  })

  it("does not have the main one miss Energy Recharge or its build for them", () => {
    const first = tried("MAB", { M: loss(0), A: loss(9), B: loss(4) })
    const missing = loss(0, { rolls: 0.5, recharge: 3 })
    expect(orderOf([first, tried("AMB", { M: missing, A: loss(0), B: loss(0) })])).toBe("MAB")
    const broken = loss(undefined, { broken: true })
    expect(orderOf([first, tried("AMB", { M: broken, A: loss(0), B: loss(0) })])).toBe("MAB")
  })

  it("breaks the fewest builds first, whatever the numbers", () => {
    const broken = tried("MAB", { M: loss(0), A: loss(0, { broken: true }), B: loss(0) })
    expect(orderOf([broken, tried("AMB", { M: loss(2), A: loss(20), B: loss(10) })])).toBe("AMB")
  })

  it("counts the Energy Recharge the others miss with what they lose", () => {
    const missing = tried("MAB", { M: loss(0), A: loss(1, { rolls: 5 }), B: loss(0) })
    expect(orderOf([missing, tried("MBA", { M: loss(0), A: loss(4), B: loss(1) })])).toBe("MBA")
  })

  it("then has the main one lose the least, then takes the first tried", () => {
    const others = { A: loss(2), B: loss(0) }
    const [some, none] = [
      tried("AMB", { M: loss(1), ...others }),
      tried("BMA", { M: loss(0), ...others }),
    ]
    expect(orderOf([some, none])).toBe("BMA")
    expect(orderOf([none, tried("ABM", { M: loss(0), ...others })])).toBe("BMA")
    // Rounding is no difference.
    const near = tried("ABM", { M: loss(0), A: loss(2 - 1e-9), B: loss(0) })
    expect(orderOf([none, near])).toBe("BMA")
  })

  it("has the main one pick first where every order costs it too much", () => {
    const all = [
      tried("AMB", { M: loss(5), A: loss(0), B: loss(0) }),
      tried("MAB", { M: loss(4), A: loss(9), B: loss(9) }),
      tried("MBA", { M: loss(4), A: loss(9), B: loss(1) }),
    ]
    expect(orderOf(all)).toBe("MBA")
    expect(pickedOrder(all, "M").mainFirst?.order.join("")).toBe("MBA")
  })
})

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
const HIGH = { critRate_: 10, critDMG_: 20 }
const KEYS = ["Arlecchino", "HuTao", "Yoimiya", "Diluc"]
const worn = (location: string, stats: Record<string, number> = LOW, setKey = "GladiatorsFinale") =>
  SLOTS.map(slot => made(slot, stats, { location, setKey }))
const gear = (more: Partial<GearData> = {}): GearData => ({
  ...EMPTY_GEAR,
  picked: Object.fromEntries(KEYS.map(key => [key, ANY])),
  ...more,
})
const run = (artifacts: Artifact[], members: string[], data: GearData = gear()) =>
  partyGear(
    { characters: KEYS.map(hero), weapons: [], artifacts },
    data,
    { members, main: members[0] ?? "" },
    { expected: false },
  )
const picksOf = (party: ReturnType<typeof run>, key: string) =>
  (party?.team.members.find(({ character }) => character.key === key)?.picks ?? []).map(
    ({ artifact }) => artifact,
  )
const everyPick = (party: ReturnType<typeof run>) =>
  party?.team.members.flatMap(({ character }) => picksOf(party, character.key)) ?? []

describe("partyGear", () => {
  it("picks from what the members wear and what no one does", () => {
    const free = made("circlet", HIGH)
    const others = worn("Diluc", HIGH)
    const all = [...worn("Arlecchino"), ...worn("HuTao"), ...others, free]
    const party = run(all, ["Arlecchino", "HuTao"])
    expect(party?.team.members).toHaveLength(2)
    expect(everyPick(party)).toContain(free)
    expect(everyPick(party).some(piece => others.includes(piece))).toBe(false)
  })

  it("leaves pieces pinned to someone outside it, also those a member wears", () => {
    const [free, own] = [
      made("circlet", HIGH),
      made("goblet", { critRate_: 9 }, { location: "HuTao" }),
    ]
    const rest = worn("HuTao").filter(({ slotKey }) => slotKey !== "goblet")
    const all = [...worn("Arlecchino"), ...rest, own, free, made("goblet", LOW)]
    const pins = withPin(withPin({}, all, "Diluc", free), all, "Diluc", own)
    const party = run(all, ["Arlecchino", "HuTao"], gear({ pins }))
    expect(everyPick(party)).not.toContain(free)
    expect(everyPick(party)).not.toContain(own)
    // It still counts as worn until it is taken off.
    const member = party?.team.members.find(({ character }) => character.key === "HuTao")
    expect(member?.worn.map(({ artifact }) => artifact)).toContain(own)
  })

  it("puts a piece pinned to a member on it, whoever wears it", () => {
    const pinned = made("circlet", { def_: 5 }, { location: "Diluc" })
    const all = [...worn("Arlecchino", HIGH), ...worn("HuTao", HIGH), pinned]
    const pins = withPin({}, all, "HuTao", pinned)
    expect(picksOf(run(all, ["Arlecchino", "HuTao"], gear({ pins })), "HuTao")).toContain(pinned)
  })

  it("does not touch a member kept as it is", () => {
    const all = [...worn("Arlecchino"), ...worn("HuTao", HIGH)]
    const party = run(all, ["Arlecchino", "HuTao"], gear({ kept: ["HuTao"] }))
    expect(picksOf(party, "Arlecchino").every(({ location }) => location === "Arlecchino")).toBe(
      true,
    )
    expect(party?.losses.HuTao).toEqual(loss(0))
  })

  it("does not count a piece another member keeps as lost, though it is pinned", () => {
    const own = made("circlet", { ...HIGH, def_: 5 }, { location: "HuTao" })
    const rest = worn("HuTao").filter(({ slotKey }) => slotKey !== "circlet")
    const all = [...worn("Arlecchino"), ...rest, own]
    const pins = withPin({}, all, "Arlecchino", own)
    const party = run(all, ["Arlecchino", "HuTao"], gear({ kept: ["HuTao"], pins }))
    expect(party?.losses.Arlecchino).toEqual(loss(0))
  })

  it("gears the others where there is no data on a member", () => {
    const account = { weapons: [], artifacts: [...worn("Arlecchino"), ...worn("HuTao")] }
    const characters = ["Nobody", "Arlecchino", "HuTao"].map(hero)
    const party = partyGear(
      { ...account, characters },
      gear(),
      { members: ["Nobody", "Arlecchino", "HuTao"], main: "Nobody" },
      { expected: false },
    )
    expect(party?.members).toHaveLength(3)
    expect(Object.keys(party?.losses ?? {}).sort()).toEqual(["Arlecchino", "HuTao"])
  })

  it("tells what each loses against picking alone", () => {
    // One good five for two: the one that does not get it loses by it.
    const all = [...worn("Arlecchino"), ...worn("HuTao"), ...SLOTS.map(slot => made(slot, HIGH))]
    const party = run(all, ["Arlecchino", "HuTao"])
    expect(party?.losses.Arlecchino?.by).toBeLessThanOrEqual(3)
    expect(party?.losses.HuTao?.by).toBeGreaterThan(3)
    expect(party?.rest).toBeCloseTo(party?.losses.HuTao?.by ?? 0)
    expect(party?.restBehindMain).toBeGreaterThanOrEqual(party?.rest ?? 0)
  })

  it("gears parties of three, each piece on one of them", () => {
    const all = [
      ...KEYS.flatMap(key => worn(key)),
      ...SLOTS.flatMap(slot => [made(slot, HIGH), made(slot, HIGH)]),
    ]
    const party = run(all, ["Yoimiya", "HuTao", "Arlecchino"])
    expect(party?.team.members).toHaveLength(3)
    const five = party?.team.members.flatMap(member =>
      groupOf(member, losesPieces(member, party.team.givenTo)) === "stay"
        ? member.worn.map(({ artifact }) => artifact)
        : picksOf(party, member.character.key),
    )
    expect(five).toHaveLength(15)
    expect(new Set(five).size).toBe(15)
  })

  it("is none for fewer than two members", () => {
    expect(run(worn("HuTao"), ["HuTao"])).toBeUndefined()
    expect(run(worn("HuTao"), ["HuTao", "NotInTheAccount"])).toBeUndefined()
  })

  it("tells of a set two members wear whose effect counts once", () => {
    const doubled = (first: string, second: string) => {
      const picked = { Arlecchino: CURRENT, HuTao: CURRENT }
      const all = [...worn("Arlecchino", LOW, first), ...worn("HuTao", LOW, second)]
      return run(all, ["Arlecchino", "HuTao"], gear({ picked }))?.doubled
    }
    expect(doubled("NoblesseOblige", "NoblesseOblige")).toEqual([
      { set: "NoblesseOblige", characterKeys: expect.arrayContaining(["Arlecchino", "HuTao"]) },
    ])
    expect(doubled("NoblesseOblige", "Instructor")).toEqual([])
    expect(doubled("GladiatorsFinale", "GladiatorsFinale")).toEqual([])
  })
})
