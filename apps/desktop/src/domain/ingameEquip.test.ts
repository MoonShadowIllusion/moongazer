// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import type { Account } from "./account"
import type { Artifact, Character, SlotKey, Weapon } from "./good"
import { equipJob, levelOrder } from "./ingameEquip"

type Options = { location?: string; level?: number; setKey?: string; totalRolls?: number }

function piece(guid: string | undefined, slotKey: SlotKey, options: Options = {}) {
  const artifact: Artifact = {
    setKey: options.setKey ?? "GladiatorsFinale",
    slotKey,
    level: options.level ?? 20,
    rarity: 5,
    mainStatKey: "hp",
    location: options.location ?? "",
    lock: false,
    substats: [],
    unactivatedSubstats: [],
    astralMark: false,
    elixirCrafted: false,
    totalRolls: options.totalRolls ?? 8,
    guid,
  }
  return artifact
}

function character(key: string, level: number): Character {
  const talent = { auto: 1, skill: 1, burst: 1 }
  return { key, level, ascension: 6, constellation: 0, talent }
}

function weapon(location: string, guid: string | undefined): Weapon {
  return { key: "DullBlade", level: 1, ascension: 0, refinement: 1, location, lock: false, guid }
}

function account(artifacts: Artifact[]): Account {
  return {
    characters: [
      character("Xiangling", 80),
      character("TravelerAnemo", 90),
      character("HuTao", 90),
      character("Bennett", 70),
    ],
    weapons: [
      weapon("Xiangling", "100"),
      weapon("Traveler", "101"),
      weapon("HuTao", "102"),
      weapon("Bennett", "103"),
    ],
    artifacts,
    materials: new Map(),
    characterInfo: new Map(),
  }
}

describe("levelOrder", () => {
  it("lists by level, then the newest set first, then by rolls and the newest piece", () => {
    const order = levelOrder([
      { ...piece("1", "flower", { level: 16 }), guid: "1" },
      { ...piece("2", "flower", { setKey: "GladiatorsFinale" }), guid: "2" },
      { ...piece("3", "flower", { setKey: "HeartOfTheFurnace" }), guid: "3" },
      { ...piece("4", "flower", { setKey: "HeartOfTheFurnace", totalRolls: 9 }), guid: "4" },
      { ...piece("5", "flower", { setKey: "HeartOfTheFurnace" }), guid: "5" },
    ])
    expect(order).toEqual([
      { guid: "4", group: 0 },
      { guid: "5", group: 0 },
      { guid: "3", group: 0 },
      { guid: "2", group: 3 },
      { guid: "1", group: 4 },
    ])
  })

  it("lists starred pieces first within their set and level only", () => {
    const starred = { ...piece("1", "flower"), guid: "1", astralMark: true }
    const order = levelOrder([
      { ...piece("2", "flower", { totalRolls: 9 }), guid: "2" },
      starred,
      { ...piece("3", "flower", { setKey: "HeartOfTheFurnace" }), guid: "3" },
      { ...starred, guid: "4", level: 16 },
    ])
    expect(order).toEqual([
      { guid: "3", group: 0 },
      { guid: "1", group: 1 },
      { guid: "2", group: 1 },
      { guid: "4", group: 3 },
    ])
  })
})

describe("equipJob", () => {
  const flower = piece("200", "flower", { location: "Bennett" })
  const plume = piece("201", "plume", { location: "Xiangling" })
  const sands = piece("202", "sands")
  const goblet = piece("203", "goblet", { location: "HuTao" })
  const all = [flower, plume, sands, goblet]

  it("filters the grid by element and weapon and guesses the card by level", () => {
    const job = equipJob(account(all), 7, "Xiangling", [flower])
    expect(job).toMatchObject({ weapon: "100", element: 0, weaponType: 3, card: 5, cards: 6 })
  })

  it("filters for the Traveler by weapon alone", () => {
    const job = equipJob(account(all), 7, "TravelerAnemo", [sands])
    expect(job).toMatchObject({ weapon: "101", element: null, weaponType: 0, card: 4 })
  })

  it("leaves out the pieces worn already and names who loses one", () => {
    const job = equipJob(account(all), 7, "HuTao", [flower, plume, sands, goblet])
    expect(job?.pieces.map(({ guid, slot }) => ({ guid, slot }))).toEqual([
      { guid: "200", slot: 0 },
      { guid: "201", slot: 1 },
      { guid: "202", slot: 2 },
    ])
    expect(job?.pieces[0]?.list).toEqual([{ guid: "200", group: 0 }])
    expect(job?.from).toEqual(["Bennett", "Xiangling"])
  })

  it("needs the guids auto sync writes", () => {
    expect(equipJob(account([...all, piece(undefined, "circlet")]), 7, "HuTao", [sands])).toBeNull()
    const bare = account(all)
    bare.weapons = bare.weapons.map(each => ({ ...each, guid: undefined }))
    expect(equipJob(bare, 7, "HuTao", [sands])).toBeNull()
  })
})
