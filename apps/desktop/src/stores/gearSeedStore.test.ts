// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { beforeEach, expect, it, vi } from "vitest"
import { EMPTY_GEAR } from "@/domain/gear"
import { askSeeds } from "@/domain/gearAsk"
import type { PackedSeeds } from "@/domain/gearSeeds"
import type { Artifact } from "@/domain/good"
import { useGearSeedStore } from "./gearSeedStore"

vi.mock("@/domain/gearAsk", () => ({ askSeeds: vi.fn(), endSeeds: vi.fn() }))

const piece = (lock: boolean): Artifact => ({
  setKey: "GladiatorsFinale",
  slotKey: "flower",
  level: 0,
  rarity: 5,
  mainStatKey: "hp",
  location: "",
  lock,
  substats: [],
  unactivatedSubstats: [],
  astralMark: false,
  elixirCrafted: false,
})
const account = (lock = false) => ({ characters: [], weapons: [], artifacts: [piece(lock)] })
const packed: PackedSeeds = {
  by: "any",
  kind: "damage",
  five: [0],
  slots: [{ slot: "flower", current: 0, seeds: [{ artifact: 0, chance: 0.5 }] }],
}
const stop = vi.fn()
const asked = () => vi.mocked(askSeeds).mock.calls.map(([{ character }]) => character)
const settle = () => new Promise(resolve => setTimeout(resolve, 0))
const { work, stop: leave } = useGearSeedStore.getState()

beforeEach(() => {
  vi.mocked(askSeeds).mockReset()
  vi.mocked(askSeeds).mockImplementation(() => ({ answer: Promise.resolve(packed), stop }))
  stop.mockReset()
})

it("works every character out one by one, the one shown first", async () => {
  work("1", account(), EMPTY_GEAR, ["Amber", "HuTao", "Kaeya"], "HuTao")
  expect(asked()).toEqual(["HuTao"])
  await settle()
  expect(asked()).toEqual(["HuTao", "Amber", "Kaeya"])
  expect(useGearSeedStore.getState()).toMatchObject({ working: false, error: null })
  expect(useGearSeedStore.getState().ready.size).toBe(3)
})

it("keeps the answers under other locks, with the pieces of the latest snapshot", () => {
  const next = account(true)
  work("1", next, EMPTY_GEAR, ["Amber", "HuTao", "Kaeya"])
  expect(askSeeds).not.toHaveBeenCalled()
  const seed = useGearSeedStore.getState().found.get("HuTao")?.slots[0]?.seeds[0]
  expect(seed?.artifact).toBe(next.artifacts[0])
})

it("works out anew only the character whose build changed", async () => {
  const gear = { ...EMPTY_GEAR, picked: { Amber: "any" } }
  work("1", account(), gear, ["Amber", "HuTao", "Kaeya"])
  expect(useGearSeedStore.getState().ready).toEqual(new Set(["HuTao", "Kaeya"]))
  await settle()
  expect(asked()).toEqual(["Amber"])
})

it("does not show one account the pieces of another, and ends with an error", async () => {
  vi.mocked(askSeeds).mockReturnValue({ answer: Promise.reject(new Error("no")), stop })
  work("2", { ...account(), artifacts: [] }, EMPTY_GEAR, ["Amber", "HuTao"])
  expect(useGearSeedStore.getState().found.size).toBe(0)
  await settle()
  expect(asked()).toEqual(["Amber"])
  expect(useGearSeedStore.getState()).toMatchObject({ working: false, error: "no" })
})

it("drops what is under way when the page is left", async () => {
  vi.mocked(askSeeds).mockReturnValue({ answer: new Promise(() => {}), stop })
  work("2", account(), EMPTY_GEAR, ["Amber", "HuTao"])
  leave()
  await settle()
  expect(stop).toHaveBeenCalledTimes(1)
  expect(asked()).toEqual(["Amber"])
  expect(useGearSeedStore.getState().working).toBe(false)
})
