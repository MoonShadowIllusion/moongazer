// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { text } from "@/i18n"
import { setName, setsName } from "./names"

const t = text.gear
const A = "GladiatorsFinale"
const B = "NoblesseOblige"
const C = "EmblemOfSeveredFate"

describe("setsName", () => {
  it("names one set, or two worn two each, by the sets", () => {
    expect(setsName({ sets: [A] })).toBe(t.four(setName(A)))
    expect(setsName({ sets: [A, B] })).toBe(t.twoTwo(setName(A), setName(B)))
    expect(setsName({ sets: [A], pieces: 2 })).toBe(t.twoOf(setName(A)))
  })

  it("counts the sets where more are picked from than are worn", () => {
    expect(setsName({ sets: [A, B], pieces: 4 })).toBe(t.fourOf(2))
    expect(setsName({ sets: [A, B, C], pieces: 2 })).toBe(t.twoTwoOf(3))
  })

  it("says so when any set will do", () => {
    expect(setsName({ sets: [] })).toBe(t.by.any)
  })
})
