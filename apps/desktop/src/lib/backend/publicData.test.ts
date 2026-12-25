// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { parseIndex } from "./publicData"

describe("public indexes", () => {
  it("validates non-empty unique sorted map IDs", () => {
    const markers = { 101: [15], 307: [17, 23] }
    expect(parseIndex("spincrystals", { markers })).toEqual({ markers })
    expect(parseIndex("spincrystals", null)).toBeNull()
    for (const values of [[], [0], [-1], [1.5], [2 ** 32], ["1"], [23, 17], [15], [17, 17]]) {
      expect(() => parseIndex("spincrystals", { markers: { ...markers, 307: values } })).toThrow()
    }
  })

  it("allows one guide provider to be missing", () => {
    const guides = { 10001: { miyoushe_id: "123", hoyolab_id: null } }
    expect(parseIndex("characters", { guides })).toEqual({ guides })
    expect(() => parseIndex("spincrystals", { guides })).toThrow()
    for (const id of [false, null, "", "../topic", "a&redirect=1"]) {
      expect(() =>
        parseIndex("characters", { guides: { 10001: { miyoushe_id: id, hoyolab_id: null } } }),
      ).toThrow()
    }
  })

  it("passes the default gear builds on as they are", () => {
    const presets = { FakeHero: [{ id: "x", future: 1 }] }
    const sent = { version: "v", updated_at: "2026-12-23T00:00:00Z", presets }
    expect(parseIndex("gear", sent)).toEqual({
      gear: { version: "v", updatedAt: sent.updated_at, presets },
    })
    expect(parseIndex("gear", null)).toBeNull()
    for (const bad of [{ presets: null }, { version: 1 }, { updated_at: null }]) {
      expect(() => parseIndex("gear", { ...sent, ...bad })).toThrow()
    }
  })
})
