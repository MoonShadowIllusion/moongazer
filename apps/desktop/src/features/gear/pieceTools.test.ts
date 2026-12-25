// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import type { Artifact } from "@/domain/good"
import { text } from "@/i18n"
import { useGearViewStore } from "@/stores/gearViewStore"
import { gearActions } from "./PieceTools"

const piece = (given: Partial<Artifact> = {}): Artifact => ({
  setKey: "FakeSet",
  slotKey: "sands",
  level: 20,
  rarity: 5,
  mainStatKey: "atk_",
  location: "",
  lock: false,
  substats: [],
  unactivatedSubstats: [],
  astralMark: false,
  elixirCrafted: false,
  guid: "11",
  ...given,
})

const labels = (artifact: Artifact, mark?: "keep" | "drop") =>
  gearActions({ artifact, artifacts: [artifact], mark }).map(({ label }) => label)

describe("gearActions", () => {
  const { keepTip, dropTip, undrop } = text.gear.marks
  const { similar } = text.gear.value

  it("offers each mark, or to take the one it has off, and the pieces like it", () => {
    expect(labels(piece())).toEqual([keepTip, dropTip, similar])
    expect(labels(piece(), "drop")).toEqual([keepTip, undrop, similar])
  })

  it("leaves out what a piece without an id or below 5 stars cannot have", () => {
    expect(labels(piece({ guid: undefined }))).toEqual([similar])
    expect(labels(piece({ rarity: 4 }))).toEqual([])
  })

  it("shows the pieces like it in the tidying tab", () => {
    const artifact = piece()
    const like = gearActions({ artifact, artifacts: [artifact], mark: undefined }).at(-1)
    like?.onAction()
    const { view, group, slot, set, main } = useGearViewStore.getState()
    expect([view, group, slot, set, main]).toEqual(["tidy", "all", "sands", "FakeSet", "atk_"])
  })
})
