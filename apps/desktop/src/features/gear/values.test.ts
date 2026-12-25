// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { afterEach, expect, it } from "vitest"
import { BUNDLED_PRESETS, EMPTY_GEAR, setPresets } from "@/domain/gear"
import { tableOf } from "./values"

afterEach(() => setPresets(BUNDLED_PRESETS))

it("reads the table anew for other default builds only", () => {
  const talent = { auto: 1, skill: 1, burst: 1 }
  const hero = { key: "HuTao", level: 90, ascension: 6, constellation: 0, talent }
  const account = { characters: [hero], weapons: [], artifacts: [] }
  const table = tableOf(account, EMPTY_GEAR)
  expect(tableOf(account, EMPTY_GEAR)).toBe(table)
  setPresets({ ...BUNDLED_PRESETS, version: "next" })
  expect(tableOf(account, EMPTY_GEAR)).not.toBe(table)
})
