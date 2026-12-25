// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { battleOf } from "./damage"
import { builds as data } from "./gameBuilds"
import { ANY, BY_WEIGHTS, buildsOf, CURRENT, EMPTY_GEAR, type GearData, type Limits } from "./gear"
import {
  changeBy,
  groupOf,
  improves,
  lineUp,
  losesPieces,
  lowers,
  packTeam,
  swaps,
  unpackTeam,
} from "./gearTeam"
import { buildGoals, teamGear } from "./gearTeamSearch"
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
/** Five pieces of a set with the same substats, worn by `location`. */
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
const LOW = [{ key: "critRate_", value: 5 }]
const CRIT = [
  { key: "critRate_", value: 10 },
  { key: "critDMG_", value: 20 },
]
const account = (artifacts: Artifact[]) => ({
  characters: [hero("Arlecchino"), hero("HuTao"), hero("Furina")],
  weapons: [],
  artifacts,
})
/** Sets aside, so only the scores decide. */
const gear = (more: Partial<GearData> = {}): GearData => ({
  ...EMPTY_GEAR,
  picked: { Arlecchino: ANY, HuTao: ANY, Furina: ANY },
  ...more,
})
const OWN = { fromOthers: false, expected: false }
const ALL = { fromOthers: true, expected: false }

describe("buildGoals", () => {
  it("leaves room for all the CRIT Rate frozen enemies are hit with", () => {
    const goals = (key: string, set: string, artifacts: Artifact[], entry?: string) => {
      const mains = { sands: [], goblet: [], circlet: [] }
      const build = { id: "f", name: "", sets: [set], mains, entry }
      const data = gear({ builds: { [key]: [build] } })
      return buildGoals({ characters: [hero(key)], weapons: [], artifacts }, data, key, OWN).builds
        .f
    }
    const strayer = five("BlizzardStrayer", CRIT)
    // Half of the set's 40% is counted for her with the set, and nothing without it.
    const worn = five("GladiatorsFinale", LOW, "KamisatoAyaka")
    const usual = goals("KamisatoAyaka", "GladiatorsFinale", worn)?.autoCap ?? 0
    expect(goals("KamisatoAyaka", "BlizzardStrayer", strayer)).toMatchObject({
      autoCap: usual - 20,
      frozenCap: usual - 40,
    })
    expect(goals("KamisatoAyaka", "BlizzardStrayer", worn)?.frozenCap).toBe(usual - 40)
    expect(goals("KamisatoAyaka", "GladiatorsFinale", worn)?.frozenCap).toBeUndefined()
    // None of it is counted for her with Melt, and all of it without.
    const [, plain, melt] = battleOf(hero("Ganyu"), undefined, [])?.entries ?? []
    const melted = goals("Ganyu", "BlizzardStrayer", strayer, melt?.title)
    expect(melted?.frozenCap).toBe((melted?.autoCap ?? 0) - 40)
    const shots = goals("Ganyu", "BlizzardStrayer", strayer, plain?.title)
    expect(shots).toMatchObject({ entry: plain?.title, autoCap: 25 })
    expect(shots?.frozenCap).toBeUndefined()
    expect(goals("Ganyu", "BlizzardStrayer", [], plain?.title)?.frozenCap).toBeUndefined()
  })

  it("leaves that room where a build with sets to pick from comes to the set", () => {
    const goals = (artifacts: Artifact[], limits?: Limits) => {
      const sets = ["GladiatorsFinale", "BlizzardStrayer"]
      const mains = { sands: [], goblet: [], circlet: [] }
      const build = { id: "f", name: "", sets, pieces: 4 as const, mains, limits }
      const data = gear({ builds: { KamisatoAyaka: [build] } })
      const source = { characters: [hero("KamisatoAyaka")], weapons: [], artifacts }
      return buildGoals(source, data, "KamisatoAyaka", OWN).builds.f
    }
    const worn = five("GladiatorsFinale", LOW, "KamisatoAyaka")
    const strayer = five("BlizzardStrayer", CRIT)
    expect(goals([...worn, ...strayer])?.frozenCap).toBeDefined()
    const other = [...five("GladiatorsFinale", CRIT), ...five("BlizzardStrayer", LOW)]
    expect(goals(other)?.frozenCap).toBeUndefined()
    // Out of reach: what is worn stays, and the reading is of the pieces closest to it.
    expect(goals([...worn, ...strayer], { critRate_: { min: 100 } })?.frozenCap).toBeDefined()
  })
})

describe("teamGear", () => {
  it("lets the characters ranked in a tier pick first", () => {
    const spare = five("BloodstainedChivalry", CRIT)
    const pieces = [
      ...five("GladiatorsFinale", LOW, "Arlecchino"),
      ...five("NoblesseOblige", LOW, "HuTao"),
      ...spare,
    ]
    const team = teamGear(account(pieces), gear({ tiers: [["HuTao"]] }), OWN)
    expect(team.members.map(member => member.character.key)).toEqual(["HuTao", "Arlecchino"])
    expect(team.members.map(member => swaps(member).length)).toEqual([5, 0])
    const [first] = team.members
    expect(first && lowers(first)).toBe(false)
    expect(spare.map(piece => team.givenTo.get(piece))).toEqual(SLOTS.map(() => "HuTao"))
    const other = teamGear(account(pieces), gear({ tiers: [["Arlecchino"]] }), OWN)
    expect(other.members.map(member => swaps(member).length)).toEqual([5, 0])
    expect(other.members[0]?.character.key).toBe("Arlecchino")
  })

  it("passes over the characters ranked that the account does not have", () => {
    const pieces = account([
      ...five("GladiatorsFinale", LOW, "Arlecchino"),
      ...five("BloodstainedChivalry", CRIT),
    ])
    const team = teamGear(pieces, gear({ tiers: [["Durin", "HuTao"], ["Arlecchino"]] }), OWN)
    expect(team).toEqual(teamGear(pieces, gear({ tiers: [["HuTao"], ["Arlecchino"]] }), OWN))
  })

  it("ranks the characters without a place by what they score now", () => {
    const pieces = [
      ...five("GladiatorsFinale", LOW, "Arlecchino"),
      ...five("NoblesseOblige", CRIT, "HuTao"),
    ]
    const team = teamGear(account(pieces), gear(), OWN)
    expect(team.members.map(member => member.character.key)).toEqual(["HuTao", "Arlecchino"])
  })

  it("takes pieces worn by others only when allowed", () => {
    const hers = five("NoblesseOblige", CRIT, "HuTao")
    const pieces = [...five("GladiatorsFinale", LOW, "Arlecchino"), ...hers]
    const tiers = [["Arlecchino", "HuTao"]]
    const own = teamGear(account(pieces), gear({ tiers }), OWN)
    expect(own.members.map(member => swaps(member).length)).toEqual([0, 0])
    const all = teamGear(account(pieces), gear({ tiers }), ALL)
    // The first takes the better pieces, and the second what the first took off.
    expect(all.members.map(member => swaps(member).length)).toEqual([5, 5])
    expect(hers.map(piece => all.givenTo.get(piece))).toEqual(SLOTS.map(() => "Arlecchino"))
  })

  it("leaves a kept character's pieces alone", () => {
    const hers = five("NoblesseOblige", CRIT, "HuTao")
    const pieces = [...five("GladiatorsFinale", LOW, "Arlecchino"), ...hers]
    const team = teamGear(
      account(pieces),
      gear({ tiers: [["Arlecchino", "HuTao"]], kept: ["HuTao"] }),
      ALL,
    )
    const [first, second] = team.members
    expect(first && swaps(first)).toEqual([])
    expect(second?.kept).toBe(true)
    expect(second?.picks?.map(pick => pick.artifact)).toEqual(hers)
  })

  it("never gives a piece to two characters", () => {
    // Her sets are to stay, and the one before her takes every piece of them.
    const hers = five("NoblesseOblige", CRIT, "HuTao")
    const pieces = [...five("GladiatorsFinale", LOW, "Arlecchino"), ...hers]
    const team = teamGear(
      account(pieces),
      gear({ tiers: [["Arlecchino", "HuTao"]], picked: { Arlecchino: ANY, HuTao: CURRENT } }),
      ALL,
    )
    const [first, second] = team.members
    expect(first?.picks?.map(pick => pick.artifact)).toEqual(hers)
    expect(second?.short).toBe(true)
    expect(second?.picks?.map(pick => pick.artifact.setKey)).toEqual(
      SLOTS.map(() => "GladiatorsFinale"),
    )
    expect(hers.map(piece => team.givenTo.get(piece))).toEqual(SLOTS.map(() => "Arlecchino"))
  })

  it("does not leave a character what another took when only stat weights judge it", () => {
    // The first may take from those after it; the second cannot make up its build.
    const hers = five("NoblesseOblige", CRIT, "HuTao")
    const pieces = [...five("GladiatorsFinale", LOW, "Arlecchino"), ...hers]
    const build = {
      id: "w",
      name: "",
      sets: ["ThunderingFury"],
      mains: { sands: [], goblet: [], circlet: [] },
      entry: BY_WEIGHTS,
    }
    const team = teamGear(
      account(pieces),
      gear({
        tiers: [["Arlecchino", "HuTao"]],
        picked: { Arlecchino: ANY },
        builds: { HuTao: [build] },
      }),
      ALL,
    )
    const given = team.members.flatMap(member => member.picks?.map(pick => pick.artifact) ?? [])
    expect(given).toHaveLength(10)
    expect(new Set(given).size).toBe(10)
  })

  it("leaves a character what it wears when its pieces are not advised", () => {
    // The first would lose by its default build's set, and is not to be changed with the rest.
    const his = five("GladiatorsFinale", CRIT, "Arlecchino")
    const spare = five("BloodstainedChivalry", LOW)
    const hers = five("NoblesseOblige", LOW, "HuTao")
    const build = {
      id: "b",
      name: "",
      sets: ["BloodstainedChivalry"],
      mains: { sands: [], goblet: [], circlet: [] },
    }
    const team = teamGear(
      account([...his, ...spare, ...hers]),
      gear({
        tiers: [["Arlecchino", "HuTao"]],
        picked: { HuTao: ANY },
        builds: { Arlecchino: [build] },
      }),
      ALL,
    )
    const [first, second] = team.members
    expect(first?.unadvised).toBe(true)
    expect(first && swaps(first).length).toBeGreaterThan(0)
    expect(first && improves(first)).toBe(false)
    // The better pieces he keeps are not the next one's to take.
    expect(second?.picks?.some(({ artifact }) => his.includes(artifact))).toBe(false)
    expect(his.map(piece => team.givenTo.get(piece))).toEqual(SLOTS.map(() => "Arlecchino"))
  })

  it("leaves a character what it wears when no pieces are inside its ranges", () => {
    const his = five("GladiatorsFinale", LOW, "Arlecchino")
    const hers = five("NoblesseOblige", LOW, "HuTao")
    const build = {
      id: "b",
      name: "",
      sets: [],
      mains: { sands: [], goblet: [], circlet: [] },
      limits: { eleMas: { min: 900 } },
    }
    const team = teamGear(
      account([...his, ...hers, ...five("BloodstainedChivalry", CRIT)]),
      gear({
        tiers: [["Arlecchino", "HuTao"]],
        picked: { HuTao: ANY },
        builds: { Arlecchino: [build] },
      }),
      ALL,
    )
    const [first, second] = team.members
    expect(first && swaps(first)).toEqual([])
    expect(first && improves(first)).toBe(false)
    expect(first?.closest?.stats.eleMas).toBeLessThan(900)
    expect(first).not.toHaveProperty("nearest")
    expect(his.map(piece => team.givenTo.get(piece))).toEqual(SLOTS.map(() => "Arlecchino"))
    expect(second && swaps(second)).toHaveLength(5)
  })

  describe("with a character that has to choose", () => {
    // Her second build asks for more Energy Recharge, which only the weaker spare pieces give.
    const [preset] = buildsOf(EMPTY_GEAR, "Furina")
    if (!preset) throw new Error("no default build")
    const [set = ""] = preset.sets
    const hers = five(set, [...CRIT, { key: "hp_", value: 10 }], "Furina")
    const spare = five(set, [{ key: "enerRech_", value: 30 }])
    const his = five("GladiatorsFinale", LOW, "HuTao")
    const mains = { sands: [], goblet: [], circlet: [] }
    const data = (order: string[]) =>
      gear({
        tiers: [order],
        picked: { HuTao: ANY, Furina: "b" },
        builds: { Furina: [preset, { id: "b", name: "", sets: [set], mains }] },
      })
    const work = (order: string[], options: typeof ALL) => {
      const team = teamGear(account([...his, ...hers, ...spare]), data(order), options)
      const member = (key: string) => {
        const found = team.members.find(({ character }) => character.key === key)
        if (!found) throw new Error(`no ${key}`)
        return found
      }
      return { team, furina: member("Furina"), hutao: member("HuTao") }
    }
    const isHers = ({ artifact }: { artifact: Artifact }) => hers.includes(artifact)

    it("keeps what she wears from those after her", () => {
      const { team, furina, hutao } = work(["Furina", "HuTao"], ALL)
      expect(furina.unadvised).toBe(false)
      expect(groupOf(furina)).toBe("choose")
      expect(hutao.picks?.some(isHers)).toBe(false)
      expect(losesPieces(furina, team.givenTo)).toBe(false)
    })

    it("keeps what she wears from those before her", () => {
      const { team, furina, hutao } = work(["HuTao", "Furina"], ALL)
      expect(groupOf(furina)).toBe("choose")
      expect(hutao.picks?.some(isHers)).toBe(false)
      expect(losesPieces(furina, team.givenTo)).toBe(false)
    })

    it("holds the pieces suggested to her while no one takes from others", () => {
      const { team, furina, hutao } = work(["Furina", "HuTao"], OWN)
      expect(groupOf(furina)).toBe("choose")
      const picks = furina.picks?.map(({ artifact }) => artifact) ?? []
      expect(picks.some(piece => spare.includes(piece))).toBe(true)
      expect(picks.map(piece => team.givenTo.get(piece))).toEqual(SLOTS.map(() => "Furina"))
      expect(swaps(hutao)).toEqual([])
    })
  })

  it("counts a slot left empty as a change", () => {
    const flower = five("NoblesseOblige", CRIT, "HuTao").slice(0, 1)
    const rest = five("GladiatorsFinale", LOW, "Arlecchino").slice(1)
    const team = teamGear(
      account([...rest, ...flower]),
      gear({ tiers: [["Arlecchino", "HuTao"]] }),
      ALL,
    )
    const [first, second] = team.members
    expect(first && swaps(first)).toEqual(["flower"])
    expect(second && swaps(second)).toEqual(["flower"])
    expect(second && lowers(second)).toBe(true)
  })

  it("tells a gain worth a change from one that is not", () => {
    const pieces = [...five("GladiatorsFinale", LOW, "HuTao"), ...five("NoblesseOblige", CRIT)]
    const [member] = teamGear(account(pieces), gear(), OWN).members
    if (!member?.next) throw new Error("no suggestion")
    const { now, next } = member
    const at = (value: number, short = 0) => ({ ...next, value: now.value * value, short })
    // Coming inside a range the player set is worth anything; keeping out of it is no change.
    const out = { ...now, outside: 3 }
    expect(improves({ ...member, now: out, next: at(0.5, 5) })).toBe(true)
    expect(improves({ ...member, now: out, next: out, closest: at(0.5) })).toBe(false)
    expect(improves(member)).toBe(true)
    expect(improves({ ...member, next: at(1.004) })).toBe(false)
    expect(improves({ ...member, next: at(1.006) })).toBe(true)
    // Reaching the Energy Recharge asked for is worth damage; only coming closer is not told as one.
    expect(improves({ ...member, now: { ...now, short: 20 }, next: at(0.8) })).toBe(true)
    expect(improves({ ...member, now: { ...now, short: 20 }, next: at(0.8, 5) })).toBe(false)
    expect(improves({ ...member, next: at(1.2, 5) })).toBe(false)
  })

  it("tells a gain by stat weights by the build's own points", () => {
    const pieces = [...five("GladiatorsFinale", LOW, "HuTao"), ...five("NoblesseOblige", CRIT)]
    const [member] = teamGear(account(pieces), gear(), OWN).members
    if (!member?.next) throw new Error("no suggestion")
    const now = { ...member.now, kind: BY_WEIGHTS as typeof BY_WEIGHTS, value: 1000, score: 100 }
    const to = (value: number, score: number) => ({
      ...member,
      now,
      next: { ...now, value, score },
    })
    // The artifact score weighs the stats otherwise, and may go the other way.
    expect(improves(to(1230, 90))).toBe(true)
    expect(lowers(to(1230, 90))).toBe(false)
    expect(improves(to(900, 110))).toBe(false)
    expect(lowers(to(900, 110))).toBe(true)
    // In rolls of a stat of full weight: too little to show is no change.
    expect(changeBy(now, to(1230, 90).next)).toBeCloseTo(2.3)
    expect(improves(to(1004, 100))).toBe(false)
    expect(improves(to(1006, 100))).toBe(true)
  })

  it("never takes from a character that has to choose, with every default build", () => {
    let state = 7
    const below = (n: number) => {
      state = (state * 1664525 + 1013904223) % 2 ** 32
      return Math.floor((state / 2 ** 32) * n)
    }
    const from = <T>(list: readonly T[]): T => list[below(list.length)] as T
    const mains: Record<string, readonly string[]> = {
      flower: ["hp"],
      plume: ["atk"],
      sands: ["atk_", "hp_", "def_", "eleMas", "enerRech_"],
      goblet: ["pyro_dmg_", "hydro_dmg_", "cryo_dmg_", "atk_", "hp_", "def_"],
      circlet: ["critRate_", "critDMG_", "atk_", "hp_", "def_", "eleMas"],
    }
    const rolls = { atk_: 5, hp_: 5, def_: 6, eleMas: 20, critRate_: 3.3, critDMG_: 6.6 }
    const drawn = (setKey: string, slot: number, most: number, location = ""): Artifact => {
      const [piece] = five(setKey, [], location).slice(slot)
      if (!piece) throw new Error("no such slot")
      const substats = Object.entries({ ...rolls, enerRech_: 5.5 })
        .filter(() => below(2) > 0)
        .slice(0, 4)
        .map(([key, value]) => ({ key, value: value * (1 + below(most)) }))
      return { ...piece, mainStatKey: from(mains[piece.slotKey] ?? []), substats }
    }
    const keys = Object.keys(data.gearPresets)
    const chosen = [OWN, ALL].map(options => {
      let count = 0
      for (let start = options.fromOthers ? 0 : 6; start < keys.length; start += 12) {
        const some = keys.slice(start, start + 6)
        const sets = some.map(key => buildsOf(EMPTY_GEAR, key)[0]?.sets[0] ?? "Berserker")
        // Each wears another's set, and the bag has its own, which is worse.
        const artifacts = some.flatMap((key, i) =>
          SLOTS.flatMap((_, slot) => [
            drawn(sets[(i + 1) % sets.length] ?? "Berserker", slot, 4, key),
            drawn(sets[i] ?? "Berserker", slot, 1),
          ]),
        )
        const characters = some.map(key => ({ ...hero(key), constellation: below(7) }))
        const team = teamGear({ characters, weapons: [], artifacts }, EMPTY_GEAR, options)
        const choosing = team.members.filter(member => groupOf(member) === "choose")
        count += choosing.length
        expect(choosing.filter(member => losesPieces(member, team.givenTo))).toEqual([])
        for (const member of team.members) {
          if (groupOf(member, losesPieces(member, team.givenTo)) !== "change") continue
          const owners = member.picks?.map(({ artifact }) => team.givenTo.get(artifact)) ?? []
          expect(new Set(owners)).toEqual(new Set([member.character.key]))
        }
      }
      return count
    })
    expect(Math.min(...chosen)).toBeGreaterThan(3)
  }, 20_000)

  it("sorts characters by what is to be done about them", () => {
    const pieces = [...five("GladiatorsFinale", LOW, "HuTao"), ...five("NoblesseOblige", CRIT)]
    const [member] = teamGear(account(pieces), gear(), OWN).members
    if (!member?.next) throw new Error("no suggestion")
    const { now, next } = member
    const at = (value: number, short = 0) => ({ ...next, value: now.value * value, short })
    const low = { ...now, short: 5 }
    expect(groupOf(member)).toBe("change")
    expect(groupOf({ ...member, picks: member.worn })).toBe("stay")
    // Less than half a percent more is nothing to change for, unless a piece goes to another.
    expect(groupOf({ ...member, next: at(1.004) })).toBe("stay")
    expect(groupOf({ ...member, next: at(1.004) }, true)).toBe("change")
    expect(groupOf({ ...member, next: at(0.8), unadvised: true })).toBe("choose")
    expect(groupOf({ ...member, next: at(1), closest: at(1.2) })).toBe("choose")
    // The Energy Recharge missing is bought with a lower number, or comes with a higher one.
    expect(groupOf({ ...member, now: low, next: at(0.8) })).toBe("choose")
    expect(groupOf({ ...member, now: low, next: at(1.2) })).toBe("change")
    // What the player asked for is changed to, whatever it costs.
    expect(groupOf({ ...member, next: at(0.8) })).toBe("change")
    expect(groupOf({ ...member, now: { ...low, outside: 3 }, next: at(0.8) })).toBe("change")
    expect(changeBy(now, at(1.2))).toBeCloseTo(20)
    const [piece] = member.worn
    if (!piece) throw new Error("no piece")
    expect(losesPieces(member, new Map([[piece.artifact, "Furina"]]))).toBe(true)
    expect(losesPieces(member, new Map([[piece.artifact, "HuTao"]]))).toBe(false)
  })

  it("lines the characters up as they will be geared, before they are", () => {
    const pieces = [
      ...five("GladiatorsFinale", LOW, "Arlecchino"),
      ...five("NoblesseOblige", CRIT, "HuTao"),
    ]
    const data = gear({ tiers: [["Arlecchino"]], kept: ["HuTao"] })
    const { members, bench } = lineUp(account(pieces), data, OWN)
    const team = teamGear(account(pieces), data, OWN)
    expect(bench).toEqual(team.bench)
    expect(
      members.map(({ character, kept, scored }) => ({ character, kept, worn: scored })),
    ).toEqual(team.members.map(({ character, kept, worn }) => ({ character, kept, worn })))
  })

  it("comes back from the worker with the account's own pieces", () => {
    const pieces = [...five("GladiatorsFinale", LOW, "Arlecchino"), ...five("NoblesseOblige", CRIT)]
    const team = teamGear(account(pieces), gear(), OWN)
    const back = unpackTeam(structuredClone(packTeam(team, pieces)), pieces)
    expect(back).toEqual(team)
    expect(back.members[0]?.picks?.every(({ artifact }) => pieces.includes(artifact))).toBe(true)
  })

  it("benches a character that wears nothing until it is ranked", () => {
    const pieces = [...five("GladiatorsFinale", LOW, "Arlecchino"), ...five("NoblesseOblige", CRIT)]
    const team = teamGear(account(pieces), gear({ tiers: [["Arlecchino"]] }), OWN)
    expect(team.bench.map(character => character.key)).toEqual(["HuTao", "Furina"])
    const placed = teamGear(account(pieces), gear({ tiers: [["Furina"]] }), OWN)
    expect(placed.bench.map(character => character.key)).toEqual(["HuTao"])
    expect(placed.members.map(member => member.character.key)).toEqual(["Furina", "Arlecchino"])
    expect(placed.members.map(member => swaps(member).length)).toEqual([5, 0])
  })
})
