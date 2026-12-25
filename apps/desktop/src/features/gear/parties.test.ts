// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { beforeEach, describe, expect, it, vi } from "vitest"
import { buildsOf, CURRENT, EMPTY_GEAR } from "@/domain/gear"
import type { ShownParty } from "@/domain/gearParties"
import { useGearStore } from "@/stores/gearStore"
import { useGearViewStore } from "@/stores/gearViewStore"
import { changeParty, DRAFT, deleteParty, partyName, pickInParty } from "./parties"

vi.mock("@/lib/backend", async importOriginal => ({
  ...(await importOriginal<object>()),
  saveGearData: vi.fn(async () => {}),
}))

const saved = () => useGearStore.getState().data.parties
const shown = () => useGearViewStore.getState().party

const inGame: ShownParty = {
  id: "game:3",
  slot: 3,
  name: "",
  members: ["HuTao", "Yelan"],
  main: "HuTao",
  builds: {},
  current: false,
}

beforeEach(() => {
  // A made-up UID.
  useGearStore.setState({ uid: 100000001, data: EMPTY_GEAR, status: "ready" })
  useGearViewStore.getState().setParty(null)
})

describe("parties", () => {
  it("saves one of the game's when it is changed, by the name it is shown by", () => {
    changeParty(inGame, { main: "Yelan" })
    expect(saved()).toEqual([
      {
        id: expect.any(String),
        name: partyName(inGame),
        members: ["HuTao", "Yelan"],
        main: "Yelan",
        builds: {},
      },
    ])
    expect(shown()).toBe(saved()[0]?.id)
  })

  it("starts a new one with its first member", () => {
    changeParty(DRAFT, { members: ["HuTao"] })
    expect(saved()).toEqual([{ id: expect.any(String), name: "", members: ["HuTao"], builds: {} }])
  })

  it("does not keep a main character the player did not choose", () => {
    changeParty(DRAFT, { members: ["HuTao"] })
    const party = { ...DRAFT, id: saved()[0]?.id ?? "", members: ["HuTao"], main: "HuTao" }
    changeParty(party, { members: ["HuTao", "Yelan"] })
    expect(saved()[0]).not.toHaveProperty("main")
    changeParty(party, { main: "HuTao" })
    changeParty(party, { name: "a" })
    expect(saved()[0]?.main).toBe("HuTao")
  })

  it("changes a saved one in place, and forgets who leaves", () => {
    const party = { ...inGame, id: "p", slot: undefined, builds: { Yelan: CURRENT } }
    const { slot: _, current: __, ...raw } = party
    useGearStore.setState({ data: { ...EMPTY_GEAR, parties: [raw] } })
    changeParty(party, { members: ["Yelan"] })
    expect(saved()).toEqual([{ id: "p", name: "", members: ["Yelan"], builds: { Yelan: CURRENT } }])
    changeParty(party, { members: [] })
    expect(saved()).toHaveLength(1)
    deleteParty(party)
    expect(saved()).toEqual([])
    expect(shown()).toBeNull()
  })

  it("keeps the saved members the snapshot shown does not have", () => {
    const stored = {
      id: "p",
      name: "",
      members: ["Furina", "HuTao", "Yelan"],
      main: "Furina",
      builds: { Furina: CURRENT },
    }
    useGearStore.setState({ data: { ...EMPTY_GEAR, parties: [stored] } })
    const party = { ...inGame, id: "p", slot: undefined }
    changeParty(party, { name: "a" })
    expect(saved()).toEqual([{ ...stored, name: "a", members: ["HuTao", "Yelan", "Furina"] }])
    changeParty(party, { members: ["HuTao", "Yelan", "Nahida", "Xingqiu"] })
    expect(saved()[0]).toMatchObject({
      members: ["HuTao", "Yelan", "Nahida", "Xingqiu"],
      builds: {},
    })
  })

  it("keeps a build only where it is not the usual one", () => {
    const party = { ...inGame, id: "p", slot: undefined }
    useGearStore.setState({ data: { ...EMPTY_GEAR, parties: [party] } })
    pickInParty(EMPTY_GEAR, party, "Yelan", CURRENT)
    expect(saved()[0]?.builds).toEqual({ Yelan: CURRENT })
    const usual = buildsOf(EMPTY_GEAR, "Yelan")[0]?.id ?? ""
    pickInParty(EMPTY_GEAR, { ...party, builds: { Yelan: CURRENT } }, "Yelan", usual)
    expect(saved()[0]?.builds).toEqual({})
  })

  it("shows no party that could not be saved", () => {
    useGearStore.setState({ status: "failed" })
    changeParty(inGame, { main: "Yelan" })
    expect(shown()).toBeNull()
  })
})
