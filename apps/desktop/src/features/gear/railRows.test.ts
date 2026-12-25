// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import type { RailFilters } from "@/stores/gearViewStore"
import { type RailPerson, railRows } from "./railRows"

const PEOPLE: RailPerson[] = [
  { key: "A", name: "Amber", element: "pyro", weapon: "bow", rarity: 4 },
  { key: "B", name: "Hu Tao", element: "pyro", weapon: "polearm", rarity: 5 },
  { key: "C", name: "Yelan", element: "hydro", weapon: "bow", rarity: 5 },
  { key: "D", name: "Traveler" },
]
const ALL: RailFilters = { query: "", element: null, weaponType: null, rarity: null }
const keys = (rows: readonly RailPerson[]) => rows.map(({ key }) => key).join("")
const shown = (filters: Partial<RailFilters>) =>
  keys(railRows(PEOPLE, { ...ALL, ...filters }, null, undefined).shown)

describe("railRows", () => {
  it("filters by name, element, weapon type and rarity, all at once", () => {
    expect(shown({})).toBe("ABCD")
    expect(shown({ query: " hu " })).toBe("B")
    expect(shown({ element: "pyro" })).toBe("AB")
    expect(shown({ weaponType: "bow" })).toBe("AC")
    expect(shown({ rarity: 5 })).toBe("BC")
    expect(shown({ element: "pyro", weaponType: "bow", rarity: 4 })).toBe("A")
    expect(shown({ element: "pyro", rarity: 4, query: "x" })).toBe("")
  })

  it("keeps those with the status chosen, the furthest first", () => {
    const statuses = new Map([
      ["A", { status: "change", by: 2 }],
      ["B", { status: "choose", by: 0 }],
      ["C", { status: "change", by: 9 }],
    ])
    const rows = railRows(PEOPLE, ALL, "change", statuses)
    expect(keys(rows.shown)).toBe("CA")
    // The counts of each status are of everyone the other filters leave.
    expect(keys(rows.matching)).toBe("ABCD")
    expect(keys(railRows(PEOPLE, { ...ALL, element: "pyro" }, "change", statuses).shown)).toBe("A")
    expect(keys(railRows(PEOPLE, ALL, null, statuses).shown)).toBe("ABCD")
  })

  it("lists everyone while the statuses are not known", () => {
    expect(keys(railRows(PEOPLE, ALL, "change", undefined).shown)).toBe("ABCD")
  })
})
