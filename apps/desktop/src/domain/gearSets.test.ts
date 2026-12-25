// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { names } from "./gameData"
import { ELEMENTAL, REST, setGroups, setKinds } from "./gearSets"

describe("setGroups", () => {
  const groups = setGroups()
  const groupOf = (key: string, among = groups) => among.find(group => group.sets.includes(key))

  it("puts every set in one group", () => {
    const all = groups.flatMap(group => group.sets)
    expect([...all].sort()).toEqual(Object.keys(names.artifactSets).sort())
  })

  it("groups sets by what two pieces add", () => {
    expect(groups[0]).toMatchObject({ stat: "atk_", value: 18 })
    expect(groupOf("GladiatorsFinale")).toBe(groups[0])
    expect(groupOf("ShimenawasReminiscence")).toBe(groups[0])
    expect(groupOf("EmblemOfSeveredFate")).toMatchObject({ stat: "enerRech_", value: 20 })
    expect(groupOf("CrimsonWitchOfFlames")).toMatchObject({ stat: "pyro_dmg_", value: 15 })
  })

  it("keeps the sets whose two pieces add to no one stat last, with those it has no data for", () => {
    const withMore = setGroups(["NotASet"])
    const last = withMore.at(-1)
    expect(last?.stat).toBeUndefined()
    expect(last?.sets).toContain("NotASet")
    expect(groupOf("ThunderingFury", withMore)?.stat).toBe("electro_dmg_")
    expect(withMore.filter(group => group.stat === undefined)).toHaveLength(1)
  })
})

describe("setKinds", () => {
  const group = (stat: string | undefined, ...sets: string[]) => ({ stat, value: 1, sets })
  const groups = [
    group("atk_", "A", "B"),
    group("critRate_", "C"),
    group("pyro_dmg_", "D"),
    group("hydro_dmg_", "E", "F"),
    group("def", "G"),
    group(undefined, "H", "I"),
  ]
  const kinds = setKinds(groups)

  it("makes a kind of a group of several sets, and one of the elements' groups", () => {
    expect(kinds.map(kind => kind.id)).toEqual(["atk_:1", ELEMENTAL, REST])
    expect(kinds[1]?.groups).toEqual([groups[2], groups[3]])
  })

  it("keeps the groups of one set with the sets without a stat, last and in their order", () => {
    expect(kinds.at(-1)?.groups).toEqual([groups[1], groups[4], groups[5]])
  })

  it("puts every group of the bundled sets in one kind", () => {
    const all = setGroups()
    const inKinds = setKinds(all).flatMap(kind => kind.groups)
    expect(inKinds).toHaveLength(all.length)
    expect(new Set(inKinds)).toEqual(new Set(all))
    expect(setKinds([])).toEqual([])
  })
})
