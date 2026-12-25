// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { parseStoredWishes } from "./wishes"

describe("stored wishes", () => {
  it("puts the wishes without a record among the records by time, a ten-wish in its order", () => {
    const stored = parseStoredWishes(
      JSON.stringify({
        records: [
          ["9007199254740993", 301, 11301, 1000, ""],
          ["9007199254740994", 200, 11301, 3000, ""],
          ["9007199254740995", 200, 11301, 4000, ""],
        ],
        live: [
          [301, 11301, 2000, 0, true],
          [301, 13303, 2000, 1, true],
        ],
        radiance: ["9007199254740993"],
        marked: ["9007199254740994"],
        unmarked: ["9007199254740995"],
        readAt: null,
      }),
    )
    expect(stored.records.map(r => [r.itemId, r.time, r.live, r.radiance])).toEqual([
      [11301, 1000, undefined, "game"],
      [11301, 2000, true, "game"],
      [13303, 2000, true, "game"],
      [11301, 3000, undefined, "marked"],
      [11301, 4000, undefined, "unmarked"],
    ])
    expect(new Set(stored.records.map(r => r.id)).size).toBe(5)
  })

  it("refuses a malformed one", () => {
    const text = JSON.stringify({ records: [], live: [[301, 11301, 2000]], readAt: null })
    expect(() => parseStoredWishes(text)).toThrow()
  })
})
