// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { expect, it, vi } from "vitest"
import { EMPTY_GEAR } from "@/domain/gear"
import { askUsed } from "@/domain/gearAsk"
import type { Artifact } from "@/domain/good"
import { useGearUsedStore } from "./gearTidyStore"

vi.mock("@/domain/gearAsk", () => ({ askUsed: vi.fn(), askReach: vi.fn() }))

const piece = (guid?: string): Artifact => ({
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
  ...(guid !== undefined && { guid }),
})

it("has the pieces by id, and asks again when a saved party changes", async () => {
  vi.mocked(askUsed).mockImplementation(() => ({
    answer: Promise.resolve([
      [0, ["HuTao"]],
      [1, ["Diluc"]],
      [9, ["Furina"]],
    ]),
    stop: vi.fn(),
  }))
  const account = { characters: [], weapons: [], artifacts: [piece("7"), piece()] }
  const options = { fromOthers: false, expected: false }
  const ask = (main: string) =>
    useGearUsedStore.getState().work("1", {
      account,
      gear: EMPTY_GEAR,
      options,
      teams: [{ members: ["HuTao", "Diluc"], main, builds: {} }],
    })
  ask("HuTao")
  await vi.waitFor(() => expect(useGearUsedStore.getState().result).not.toBeNull())
  expect([...(useGearUsedStore.getState().result ?? [])]).toEqual([
    ["7", ["HuTao"]],
    ["#1", ["Diluc"]],
  ])
  ask("HuTao")
  expect(askUsed).toHaveBeenCalledTimes(1)
  ask("Diluc")
  expect(askUsed).toHaveBeenCalledTimes(2)
})
