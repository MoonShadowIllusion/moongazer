// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { expect, it } from "vitest"
import { unownedKeys } from "./unowned"

it("lists the characters an account does not have, any Traveler standing for all", () => {
  const none = unownedKeys([])
  expect(none).toContain("HuTao")
  expect(none.some(key => key.startsWith("Traveler"))).toBe(true)
  expect(none.some(key => key.startsWith("Manekin"))).toBe(false)
  const some = unownedKeys([{ key: "HuTao" }, { key: "TravelerAnemo" }])
  expect(some).not.toContain("HuTao")
  expect(some).toContain("Furina")
  expect(some.some(key => key.startsWith("Traveler"))).toBe(false)
})
