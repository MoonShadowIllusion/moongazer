// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { afterEach, expect, it, vi } from "vitest"

const KEY = "moongazer:gear:asLevelled"

/** The store as it starts with these preferences stored. */
async function start(stored: Map<string, string>) {
  vi.resetModules()
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
  })
  const { useGearViewStore } = await import("./gearViewStore")
  return useGearViewStore
}

afterEach(() => {
  vi.unstubAllGlobals()
})

it("counts artifacts at their current level unless the player chose otherwise", async () => {
  expect((await start(new Map())).getState().expected).toBe(false)
  expect((await start(new Map([[KEY, "0"]]))).getState().expected).toBe(false)
  expect((await start(new Map([[KEY, "1"]]))).getState().expected).toBe(true)
})

it("keeps the player's choice between runs", async () => {
  const stored = new Map<string, string>()
  const store = await start(stored)
  store.getState().setExpected(true)
  expect((await start(stored)).getState().expected).toBe(true)
  store.getState().setExpected(false)
  expect((await start(stored)).getState().expected).toBe(false)
})
