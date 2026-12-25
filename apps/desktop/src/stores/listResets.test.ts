// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { useAchievementListStore } from "./achievementListStore"
import { useAnecdoteListStore } from "./anecdoteListStore"
import { useArtifactListStore } from "./artifactListStore"
import { useCharacterListStore } from "./characterListStore"
import { useCookingListStore } from "./cookingListStore"
import { useFishingListStore } from "./fishingListStore"
import { useFurnishingCodexStore } from "./furnishingCodexStore"
import { useGearViewStore } from "./gearViewStore"
import { useMaterialListStore } from "./materialListStore"
import { useQuestListStore } from "./questListStore"
import { useRealmListStore } from "./realmListStore"
import { useWeaponListStore } from "./weaponListStore"
import { useWishViewsStore } from "./wishViewsStore"

/** Clearing the filters puts them and the search back, and leaves the sort, view and settings. */
describe("clearing a list's filters", () => {
  it("leaves the characters' and weapons' sort and view", () => {
    const characters = useCharacterListStore
    characters.setState({ element: "pyro", set: "x", query: "x", sort: "rarity", view: "list" })
    characters.getState().reset()
    expect(characters.getState()).toMatchObject({
      element: null,
      set: null,
      query: "",
      sort: "rarity",
      view: "list",
    })
    const weapons = useWeaponListStore
    weapons.setState({
      type: "bow",
      equip: "equipped",
      onlyUnleveled: true,
      query: "x",
      sort: "level",
      desc: false,
      view: "table",
    })
    weapons.getState().reset()
    expect(weapons.getState()).toMatchObject({
      type: null,
      equip: "all",
      onlyUnleveled: false,
      query: "",
      sort: "level",
      desc: false,
      view: "table",
    })
  })

  it("puts the artifacts', materials' and achievements' filters back", () => {
    useArtifactListStore.setState({
      slot: "flower",
      set: "x",
      equip: "equipped",
      sort: "substats",
    })
    useArtifactListStore.getState().reset()
    expect(useArtifactListStore.getState()).toMatchObject({
      slot: null,
      set: null,
      equip: "all",
      sort: "substats",
    })
    useMaterialListStore.setState({ onlyChanged: true, query: "x", tab: "food" })
    useMaterialListStore.getState().reset()
    expect(useMaterialListStore.getState()).toMatchObject({
      onlyChanged: false,
      query: "",
      tab: "develop",
    })
    const achievements = useAchievementListStore
    achievements.setState({
      goal: 1,
      filter: "done",
      version: "1.0",
      query: "x",
      hiddenShown: true,
      sort: "recent",
    })
    achievements.getState().reset()
    expect(achievements.getState()).toMatchObject({
      goal: null,
      filter: "all",
      version: null,
      query: "",
      hiddenShown: false,
      sort: "recent",
    })
  })

  it("goes back to what is left to do for the anecdotes, and keeps which recipes are shown", () => {
    const anecdotes = useAnecdoteListStore
    anecdotes.setState({ onlyTodo: false, onlyHidden: true, area: 1, character: "x", query: "x" })
    anecdotes.getState().reset()
    expect(anecdotes.getState()).toMatchObject({
      onlyTodo: true,
      onlyHidden: false,
      area: null,
      character: null,
      query: "",
    })
    const cooking = useCookingListStore
    const shown = { ended: false, otherServer: true }
    cooking.getState().setFilters({ type: ["attack", "heal"], status: ["mastered"] })
    cooking.setState({ rarity: [5, 4], special: ["any"], query: "x", shown })
    cooking.getState().reset()
    expect(cooking.getState()).toMatchObject({
      type: [],
      status: [],
      rarity: [],
      special: [],
      query: "",
      shown,
    })
  })

  it("clears the furnishing sets and the spincrystals apart", () => {
    const realm = useRealmListStore
    realm.setState({
      view: "furnishings",
      sets: "claimable",
      query: "a",
      onlyShort: false,
      place: ["indoor"],
      getting: ["craft", "buy"],
      open: 3,
      areas: [2],
      filter: ["bag", "none"],
      crystalQuery: "b",
    })
    realm.getState().resetSets()
    expect(realm.getState()).toMatchObject({
      view: "furnishings",
      sets: "all",
      query: "",
      onlyShort: true,
      place: [],
      getting: [],
      open: 3,
      areas: [2],
      filter: ["bag", "none"],
      crystalQuery: "b",
    })
    realm.getState().resetCrystals()
    expect(realm.getState()).toMatchObject({ areas: [], filter: [], crystalQuery: "" })
  })

  it("puts the furnishing archive's filters back and keeps the sort", () => {
    const codex = useFurnishingCodexStore
    const sort = { key: "have", desc: true } as const
    codex.setState({ category: "x", place: ["indoor"], rarity: [4, 5], query: "x", sort })
    codex.getState().setFilters({ origin: ["tubby"], blueprint: ["none"] })
    codex.getState().reset()
    expect(codex.getState()).toMatchObject({
      category: null,
      place: [],
      rarity: [],
      origin: [],
      blueprint: [],
      query: "",
      sort,
    })
  })

  it("puts the fishing exchange's filter and search back", () => {
    useFishingListStore.setState({
      regions: ["any"],
      filter: ["todo", "ready"],
      query: "x",
      sort: { key: "name", desc: true },
    })
    useFishingListStore.getState().reset()
    expect(useFishingListStore.getState()).toMatchObject({
      regions: [],
      filter: [],
      query: "",
      sort: { key: "name", desc: true },
    })
  })

  it("puts the quests' filters and ticks back and keeps the sort, summaries and open series", () => {
    const quests = useQuestListStore
    const sort = { key: "status", desc: true } as const
    quests.setState({ kind: "world", city: [3, "other"], status: ["todo"], query: "x", sort })
    quests.getState().setOnlyChosen(true)
    quests.getState().setOnlyOwned(true)
    quests.getState().setPeekAll(true)
    quests.getState().toggle("archon:x")
    quests.getState().reset()
    expect(quests.getState()).toMatchObject({
      kind: "all",
      city: [],
      status: [],
      query: "",
      onlyChosen: false,
      onlyOwned: false,
      peekAll: true,
      sort,
    })
    expect([...quests.getState().open]).toEqual(["archon:x"])
    quests.getState().setPeekAll(false)
  })

  it("clears each wish view on its own, the sorts kept", () => {
    const wishes = useWishViewsStore
    wishes.setState({
      bannerFilter: "weapon",
      onlyPulled: true,
      historyKind: "weapons",
      historyStar: "4",
      historySort: "count",
      historyQuery: "a",
      ranks: new Set([3]),
      query: "b",
    })
    wishes.getState().resetBanners()
    expect(wishes.getState()).toMatchObject({
      bannerFilter: "all",
      onlyPulled: false,
      historyQuery: "a",
    })
    wishes.getState().resetHistory()
    expect(wishes.getState()).toMatchObject({
      historyKind: "characters",
      historyStar: "5",
      historySort: "count",
      historyQuery: "",
      query: "b",
    })
    wishes.getState().resetRecords()
    expect([...wishes.getState().ranks]).toEqual([5, 4, 0])
    expect(wishes.getState().query).toBe("")
  })

  it("puts back the filters of one list of characters, and only its own status", () => {
    const gear = useGearViewStore
    gear.setState({ character: "HuTao" })
    gear.getState().setRail({ query: "a", element: "pyro", weaponType: "bow", rarity: 5 })
    gear.getState().setStatus("solo", "change")
    gear.getState().setStatus("builds", "own")
    gear.getState().resetRail("solo")
    expect(gear.getState()).toMatchObject({
      character: "HuTao",
      rail: { query: "", element: null, weaponType: null, rarity: null },
      status: { solo: null, builds: "own" },
    })
  })

  it("puts back the filters of everyone's tab", () => {
    const gear = useGearViewStore
    gear.getState().setTeamFilters({ query: "a", element: "pyro" })
    gear.getState().resetTeamFilters()
    expect(gear.getState().teamFilters).toEqual({ query: "", element: null })
  })

  it("leaves the gear page's tab, group and characters valued for", () => {
    const gear = useGearViewStore
    gear.setState({
      view: "tidy",
      group: "drop",
      slot: "sands",
      set: "x",
      main: "atk_",
      levels: "unlevelled",
      valuedFor: ["HuTao"],
    })
    gear.getState().reset()
    expect(gear.getState()).toMatchObject({
      view: "tidy",
      group: "drop",
      slot: null,
      set: null,
      main: null,
      levels: "all",
      valuedFor: ["HuTao"],
    })
  })
})
