// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import type { Reading } from "@/domain/gearJudge"
import type { GearPick, MemberGear } from "@/domain/gearTeam"
import type { Artifact } from "@/domain/good"
import { advisedChanges, teamGroups } from "./teamGroups"

const piece = (): Artifact => ({
  setKey: "GladiatorsFinale",
  slotKey: "flower",
  level: 20,
  rarity: 5,
  mainStatKey: "hp",
  location: "",
  lock: false,
  substats: [],
  unactivatedSubstats: [],
  astralMark: false,
  elixirCrafted: false,
})
const pick = (artifact: Artifact): GearPick => ({ artifact, score: 0 })
const reading = (value: number, short = 0): Reading => ({
  kind: "damage",
  entry: "e",
  value,
  score: 0,
  outside: 0,
  short,
  stats: {
    hp: 0,
    atk: 0,
    def: 0,
    eleMas: 0,
    critRate_: 0,
    critDMG_: 0,
    enerRech_: 0,
    elemental: 0,
    physical_dmg_: 0,
    heal_: 0,
  },
})
const member = (key: string, next: Reading, more: Partial<MemberGear> = {}): MemberGear => ({
  character: {
    key,
    level: 90,
    ascension: 6,
    constellation: 0,
    talent: { auto: 1, skill: 1, burst: 1 },
  },
  kept: false,
  worn: [pick(piece())],
  picks: [pick(piece())],
  by: "any",
  short: false,
  pins: [],
  unadvised: false,
  unrated: false,
  now: reading(100),
  next,
  useful: [],
  ...more,
})

describe("teamGroups", () => {
  it("puts each character in one group, the furthest ahead first", () => {
    const given = piece()
    const team = {
      bench: [],
      givenTo: new Map([[given, "earlier"]]),
      members: [
        member("little", reading(100.2)),
        member("some", reading(105)),
        member("chosen", reading(80)),
        member("most", reading(150)),
        member("ceded", reading(90), { worn: [pick(given)] }),
        member("recharge", reading(95), { now: reading(100, 10) }),
        member("none", reading(100), { closest: reading(120) }),
        member("sets", reading(97), { unadvised: true }),
        member("own sets", reading(90), {
          unadvised: true,
          keeping: { now: reading(100), next: reading(120), swaps: 1 },
        }),
        member("kept", reading(150), { kept: true }),
      ],
    }
    const groups = teamGroups(team)
    const keys = (group: keyof typeof groups) =>
      groups[group].map(listed => listed.member.character.key)
    expect(keys("change")).toEqual(["most", "some", "ceded", "chosen"])
    // By what keeping its own sets does, where that is suggested.
    expect(keys("choose")).toEqual(["own sets", "sets", "recharge", "none"])
    expect(groups.choose[0]).toMatchObject({ by: expect.closeTo(20), lower: true })
    expect(keys("stay")).toEqual(["little", "kept"])
    expect(groups.change.map(({ lower, ceded }) => [lower, ceded])).toEqual([
      [false, false],
      [false, false],
      [true, true],
      [true, false],
    ])
  })
})

describe("advisedChanges", () => {
  it("puts on the members to change that get a piece, in the order they pick", () => {
    const own = piece()
    const fresh = piece()
    const members = [
      member("little", reading(100.2)),
      member("some", reading(105), { picks: [pick(fresh)] }),
      member("loses", reading(90), { worn: [pick(own), pick(piece())], picks: [pick(own)] }),
      member("most", reading(150)),
    ]
    const changes = advisedChanges({ members, bench: [], givenTo: new Map() })
    expect(changes.map(({ characterKey }) => characterKey)).toEqual(["some", "most"])
    expect(changes[0]?.picks).toEqual([fresh])
  })
})
