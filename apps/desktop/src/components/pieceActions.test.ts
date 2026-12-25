// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Account } from "@/domain/account"
import type { Artifact } from "@/domain/good"
import type { Snapshot } from "@/lib/backend"
import { useAccountStore } from "@/stores/accountStore"
import { useIngameStore } from "@/stores/ingameStore"
import { ingameActions } from "./pieceActions"

const platform = vi.hoisted(() => ({ WINDOWS: true }))
vi.mock("@/lib/platform", () => platform)

const piece = (guid: string | undefined, given: Partial<Artifact> = {}): Artifact => ({
  setKey: "FakeSet",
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
  guid,
  ...given,
})

const ARTIFACTS = [
  piece("11"),
  piece("13", { lock: true }),
  piece("12", { lock: true, astralMark: true }),
  piece("14", { rarity: 4 }),
  piece(undefined),
]

function show(uid: number | null) {
  useAccountStore.setState({
    shown: { id: 1, uid } as Snapshot,
    entries: { 1: { status: "ready", account: { artifacts: ARTIFACTS } as Account } },
  })
}

const idsOf = (guid: string | undefined) => ingameActions({ guid }).map(({ id }) => id)

describe("ingameActions", () => {
  beforeEach(() => {
    platform.WINDOWS = true
    useIngameStore.setState({ asked: null, running: false })
    show(100)
  })

  it("offers the other lock and the other star than the piece has", () => {
    expect(idsOf("11")).toEqual(["lock", "star", "locate"])
    expect(idsOf("13")).toEqual(["unlock", "star", "locate"])
    expect(idsOf("12")).toEqual(["unlock", "unstar", "locate"])
  })

  it("goes by the piece as the account has it now, not as the page drew it", () => {
    expect(ingameActions(piece("12")).map(({ id }) => id)).toEqual(["unlock", "unstar", "locate"])
  })

  it("offers nothing where the game could not be told which piece it is", () => {
    expect(idsOf("14")).toEqual([])
    expect(idsOf(undefined)).toEqual([])
    expect(idsOf("99")).toEqual([])
    show(null)
    expect(idsOf("11")).toEqual([])
    show(100)
    platform.WINDOWS = false
    expect(idsOf("11")).toEqual([])
  })

  it("asks for the one piece, with the account's as the bag lists them", () => {
    const asked = (guid: string, id: string) => {
      ingameActions({ guid })
        .find(action => action.id === id)
        ?.onAction()
      return useIngameStore.getState().asked
    }
    const job = { uid: 100, order: ["13", "12", "11"], total: 5, lock: false, locate: false }
    expect(asked("11", "lock")).toEqual({
      ...job,
      lock: true,
      targets: [{ guid: "11", lock: true }],
    })
    expect(asked("12", "unlock")).toEqual({ ...job, targets: [{ guid: "12", lock: false }] })
    expect(asked("13", "star")).toEqual({
      ...job,
      targets: [{ guid: "13", lock: null, star: true }],
    })
    expect(asked("12", "unstar")).toEqual({
      ...job,
      targets: [{ guid: "12", lock: null, star: false }],
    })
    expect(asked("12", "locate")).toEqual({
      ...job,
      locate: true,
      targets: [{ guid: "12", lock: null }],
    })
  })
})
