// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { expect, it } from "vitest"
import { ANY, EMPTY_GEAR } from "./gear"
import { usedOf } from "./gearUsed"
import { type Artifact, type Character, SLOTS, type SlotKey } from "./good"

const MAINS: Record<SlotKey, string> = {
  flower: "hp",
  plume: "atk",
  sands: "atk_",
  goblet: "pyro_dmg_",
  circlet: "critDMG_",
}
const five = (critRate: number, location = "") =>
  SLOTS.map(
    (slotKey): Artifact => ({
      setKey: "GladiatorsFinale",
      slotKey,
      level: 20,
      rarity: 5,
      mainStatKey: MAINS[slotKey],
      location,
      lock: false,
      substats: [{ key: "critRate_", value: critRate }],
      unactivatedSubstats: [],
      astralMark: false,
      elixirCrafted: false,
    }),
  )
const hero = (key: string): Character => ({
  key,
  level: 90,
  ascension: 6,
  constellation: 0,
  talent: { auto: 1, skill: 1, burst: 1 },
})
const KEYS = ["Arlecchino", "HuTao", "Diluc"]
const gear = { ...EMPTY_GEAR, picked: Object.fromEntries(KEYS.map(key => [key, ANY])) }
const OPTIONS = { fromOthers: false, expected: false }

it("has the pieces everyone's tab gives out, with whom they are for", () => {
  // Someone who wears nothing is given nothing.
  const artifacts = [...five(10), ...five(1, "HuTao")]
  const account = { characters: ["HuTao"].map(hero), weapons: [], artifacts }
  const used = new Map(usedOf(account, gear, OPTIONS, []))
  expect([...used.keys()].sort()).toEqual([0, 1, 2, 3, 4])
  expect([...used.values()]).toEqual(Array(5).fill(["HuTao"]))
})

it("adds the pieces a saved party gives out", () => {
  // The best five go to the first in everyone's tab; the party has them for its own member.
  const artifacts = [...five(10), ...five(8), ...five(6), ...KEYS.flatMap(key => five(1, key))]
  const account = { characters: KEYS.map(hero), weapons: [], artifacts }
  const byPlace = (parties: Parameters<typeof usedOf>[3]) =>
    new Map(usedOf(account, gear, OPTIONS, parties))
  const alone = byPlace([])
  const both = byPlace([{ members: ["HuTao", "Diluc"], main: "Diluc", builds: {} }])
  expect(both.size).toBeGreaterThanOrEqual(alone.size)
  const names = (used: typeof alone) => [...used.values()].flat().length
  expect(names(both)).toBeGreaterThan(names(alone))
  for (const [place, keys] of alone) expect(both.get(place)).toEqual(expect.arrayContaining(keys))
})
