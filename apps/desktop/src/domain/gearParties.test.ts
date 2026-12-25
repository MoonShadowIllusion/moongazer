// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import type { GameParty } from "./account"
import { ANY, buildsOf, CURRENT, EMPTY_GEAR, type GearData, type Party } from "./gear"
import { gearInParty, partiesOf } from "./gearParties"
import type { Character } from "./good"

const hero = (key: string): Character => ({
  key,
  level: 90,
  ascension: 6,
  constellation: 0,
  talent: { auto: 1, skill: 1, burst: 1 },
})
const account = (parties?: GameParty[], currentParty?: number) => ({
  characters: ["HuTao", "Furina", "Bennett", "TravelerGeo", "TravelerAnemo"].map(hero),
  weapons: [],
  artifacts: [],
  parties,
  currentParty,
})
const inGame = (slot: number, characters: string[], name = ""): GameParty => ({
  slot,
  name,
  characters,
})
const saved = (more: Partial<Party> = {}): Party => ({
  id: "a",
  name: "",
  members: ["HuTao", "Furina"],
  builds: {},
  ...more,
})
const gear = (more: Partial<GearData> = {}): GearData => ({ ...EMPTY_GEAR, ...more })

describe("partiesOf", () => {
  it("lists the game's parties with the characters of the account", () => {
    const { game } = partiesOf(
      account(
        [
          inGame(1, ["Furina", "Traveler"], "Mine"),
          inGame(2, ["HuTao", "SomeTrialCharacter"]),
          inGame(3, ["Bennett", "Furina", "SomeTrialCharacter"]),
        ],
        3,
      ),
      gear(),
    )
    // The second has one of the account's left.
    expect(game).toMatchObject([
      { id: "game:1", slot: 1, name: "Mine", members: ["Furina", "TravelerGeo"], current: false },
      { id: "game:3", slot: 3, members: ["Bennett", "Furina"], current: true },
    ])
  })

  it("has none of the game's where they were not read", () => {
    expect(partiesOf(account(), gear())).toEqual({ saved: [], game: [] })
  })

  it("leaves out one of the game's that is saved, whatever the order", () => {
    const read = account([inGame(1, ["Furina", "HuTao"]), inGame(2, ["Furina", "Bennett"])], 1)
    const { saved: own, game } = partiesOf(read, gear({ parties: [saved()] }))
    expect(own).toMatchObject([{ id: "a", current: true }])
    expect(game.map(({ slot }) => slot)).toEqual([2])
  })

  it("takes the player's main, else the first ranked, else the first member", () => {
    const mainOf = (party: Partial<Party>, tiers: string[][] = []) =>
      partiesOf(account(), gear({ parties: [saved(party)], tiers })).saved[0]?.main
    expect(mainOf({})).toBe("HuTao")
    expect(mainOf({}, [["Bennett"], ["Furina"], ["HuTao"]])).toBe("Furina")
    expect(mainOf({ main: "HuTao" }, [["Furina"]])).toBe("HuTao")
  })

  it("keeps a member's choices when the Traveler is saved with another element", () => {
    const party = saved({
      members: ["TravelerAnemo", "Gone", "HuTao"],
      main: "TravelerAnemo",
      builds: { TravelerAnemo: ANY },
    })
    const [shown] = partiesOf(account(), gear({ parties: [party] })).saved
    expect(shown).toMatchObject({
      members: ["TravelerGeo", "HuTao"],
      main: "TravelerGeo",
      builds: { TravelerGeo: ANY },
    })
  })

  it("goes back to the usual build where the party's is gone", () => {
    const parties = [saved({ builds: { HuTao: "deleted", Furina: CURRENT } })]
    const [shown] = partiesOf(account(), gear({ parties })).saved
    expect(shown?.builds).toEqual({ Furina: CURRENT })
  })
})

describe("gearInParty", () => {
  it("gears the members as the party has it and leaves the rest", () => {
    const usual = gear({ picked: { HuTao: ANY, Furina: ANY, Bennett: ANY } })
    const first = buildsOf(usual, "HuTao")[0]?.id ?? ""
    const { picked } = gearInParty(usual, { builds: { HuTao: first, Furina: CURRENT } })
    expect(picked).toEqual({ Furina: CURRENT, Bennett: ANY })
    expect(usual.picked).toEqual({ HuTao: ANY, Furina: ANY, Bennett: ANY })
  })
})
