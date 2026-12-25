// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { create } from "zustand"
import type { Element, WeaponType } from "@/domain/elements"
import { CHANCES } from "@/domain/gearSeeds"
import { KEEP_CHANCES, KEEP_GRADES, type KeepGrade, type TidyGroup } from "@/domain/gearTidy"
import type { Artifact, SlotKey } from "@/domain/good"
import { readStored, writeStored } from "@/lib/storage"

export const GEAR_VIEWS = ["solo", "team", "party", "builds", "seeds", "tidy"] as const
/**
 * The gear page's tabs: one character's best pieces, every character's, those of a party, the builds
 * they are geared by, the pieces worth levelling for one, and which pieces to keep.
 */
export type GearView = (typeof GEAR_VIEWS)[number]
export const LEVEL_FILTERS = ["all", "unlevelled", "levelled"] as const
/** Which pieces the tidying tab shows by whether they are at their highest level. */
export type LevelFilter = (typeof LEVEL_FILTERS)[number]

const VALUED_FOR_KEY = "moongazer:gear:valuedFor"
const FROM_OTHERS_KEY = "moongazer:gear:fromOthers"
const AS_LEVELLED_KEY = "moongazer:gear:asLevelled"
const LEND_KEY = "moongazer:gear:lend"
const FOUGHT_KEY = "moongazer:gear:fought"
const UNOWNED_KEY = "moongazer:gear:unowned"
const SEED_CHANCE_KEY = "moongazer:gear:seedChance"
const KEEP_GRADE_KEY = "moongazer:gear:keepGrade"
const KEEP_CHANCE_KEY = "moongazer:gear:keepChance"

/** What the list of characters beside a tab shows; null shows any. */
export type RailFilters = {
  query: string
  element: Element | null
  weaponType: WeaponType | null
  rarity: number | null
}
const NO_FILTERS: RailFilters = { query: "", element: null, weaponType: null, rarity: null }
/** What everyone's tab shows; null shows any element. */
export type TeamFilters = Pick<RailFilters, "query" | "element">
const NO_TEAM_FILTERS: TeamFilters = { query: "", element: null }
/** The tabs with that list, each with a filter of its own by what it says of a character. */
export type RailTab = "solo" | "builds" | "seeds"
const NO_STATUS: Record<RailTab, string | null> = { solo: null, builds: null, seeds: null }

/** What the gear page shows and how its lists are filtered. */
type GearViewState = {
  view: GearView
  /** The character one-character tabs show, by key; null for the first. */
  character: string | null
  /** The party shown, by its id; null for the one in use in the game, else the first. */
  party: string | null
  /** The filters of the list beside those tabs, shared by them, and each tab's own. */
  rail: RailFilters
  status: Record<RailTab, string | null>
  teamFilters: TeamFilters
  /** Whether a character geared alone may take pieces others wear. Kept between runs. */
  lend: boolean
  /** Whether stats are shown as in battle, not as on the panel. Kept between runs. */
  fought: boolean
  /** Whether a character may take pieces worn by those that pick after it. Kept between runs. */
  fromOthers: boolean
  /** Whether a piece below its highest level counts by what levelling is expected to give. Kept between runs. */
  expected: boolean
  /** Whether the tiers show the characters the account does not have. Kept between runs. */
  unowned: boolean
  /** The least chance of doing more a piece worth levelling has, one of CHANCES. Kept between runs. */
  seedChance: number
  /** The grade from which the tidying tab keeps a piece. Kept between runs. */
  keepGrade: KeepGrade
  /** The least chance to be worth it, or of that grade, it keeps one for. Kept between runs. */
  keepChance: number
  /** The pieces that tab lists. */
  group: TidyGroup
  /** Its filters. null shows every slot, set or main stat. */
  slot: SlotKey | null
  set: string | null
  main: string | null
  levels: LevelFilter
  /** The characters pieces are valued for, by key; empty for everyone. Kept between runs. */
  valuedFor: string[]
  setView: (view: GearView) => void
  setCharacter: (character: string) => void
  setParty: (party: string | null) => void
  /** Shows a character geared alone. */
  showSolo: (character: string) => void
  /** Shows a character's builds. */
  showBuilds: (character: string) => void
  setRail: (filters: Partial<RailFilters>) => void
  setStatus: (tab: RailTab, status: string | null) => void
  /** Puts the filters of a tab's list of characters back. */
  resetRail: (tab: RailTab) => void
  setTeamFilters: (filters: Partial<TeamFilters>) => void
  resetTeamFilters: () => void
  setLend: (lend: boolean) => void
  setFought: (fought: boolean) => void
  setFromOthers: (fromOthers: boolean) => void
  setExpected: (expected: boolean) => void
  setUnowned: (unowned: boolean) => void
  setSeedChance: (seedChance: number) => void
  setSlot: (slot: SlotKey | null) => void
  setSet: (set: string | null) => void
  setMain: (main: string | null) => void
  setLevels: (levels: LevelFilter) => void
  setKeepGrade: (keepGrade: KeepGrade) => void
  setKeepChance: (keepChance: number) => void
  setGroup: (group: TidyGroup) => void
  setValuedFor: (valuedFor: string[]) => void
  /** Shows every piece of the slot, set and main stat this one has. */
  showSimilar: (artifact: Pick<Artifact, "slotKey" | "setKey" | "mainStatKey">) => void
  /** Puts the tidying tab's filters back; its group and what it keeps by stay. */
  reset: () => void
}

function storedKeys() {
  try {
    const keys: unknown = JSON.parse(readStored(VALUED_FOR_KEY) ?? "[]")
    return Array.isArray(keys) ? keys.filter(key => typeof key === "string") : []
  } catch {
    // Not a list: as with none picked.
    return []
  }
}

/** What is stored, when it is one of these; the usual one for anything else. */
function storedOf<T extends string | number>(key: string, options: readonly T[], usual: T) {
  const stored = readStored(key)
  return options.find(option => String(option) === stored) ?? usual
}

export const useGearViewStore = create<GearViewState>(update => ({
  view: "solo",
  character: null,
  party: null,
  rail: NO_FILTERS,
  status: NO_STATUS,
  teamFilters: NO_TEAM_FILTERS,
  lend: readStored(LEND_KEY) === "1",
  fought: readStored(FOUGHT_KEY) === "1",
  fromOthers: readStored(FROM_OTHERS_KEY) === "1",
  expected: readStored(AS_LEVELLED_KEY) === "1",
  unowned: readStored(UNOWNED_KEY) === "1",
  seedChance: storedOf(SEED_CHANCE_KEY, CHANCES, 0.05),
  keepGrade: storedOf(KEEP_GRADE_KEY, KEEP_GRADES, "SSS"),
  keepChance: storedOf(KEEP_CHANCE_KEY, KEEP_CHANCES, 0.1),
  group: "lock",
  slot: null,
  set: null,
  main: null,
  levels: "all",
  valuedFor: storedKeys(),
  setView: view => update({ view }),
  setCharacter: character => update({ character }),
  setParty: party => update({ party }),
  showSolo: character => update({ view: "solo", character }),
  showBuilds: character => update({ view: "builds", character }),
  setRail: filters => update(({ rail }) => ({ rail: { ...rail, ...filters } })),
  setStatus: (tab, picked) => update(({ status }) => ({ status: { ...status, [tab]: picked } })),
  resetRail: tab =>
    update(({ status }) => ({ rail: NO_FILTERS, status: { ...status, [tab]: null } })),
  setTeamFilters: filters =>
    update(({ teamFilters }) => ({ teamFilters: { ...teamFilters, ...filters } })),
  resetTeamFilters: () => update({ teamFilters: NO_TEAM_FILTERS }),
  setLend: lend => {
    writeStored(LEND_KEY, lend ? "1" : "0")
    update({ lend })
  },
  setFought: fought => {
    writeStored(FOUGHT_KEY, fought ? "1" : "0")
    update({ fought })
  },
  setFromOthers: fromOthers => {
    writeStored(FROM_OTHERS_KEY, fromOthers ? "1" : "0")
    update({ fromOthers })
  },
  setExpected: expected => {
    writeStored(AS_LEVELLED_KEY, expected ? "1" : "0")
    update({ expected })
  },
  setUnowned: unowned => {
    writeStored(UNOWNED_KEY, unowned ? "1" : "0")
    update({ unowned })
  },
  setSeedChance: seedChance => {
    writeStored(SEED_CHANCE_KEY, String(seedChance))
    update({ seedChance })
  },
  setSlot: slot => update({ slot }),
  setSet: set => update({ set }),
  setMain: main => update({ main }),
  setLevels: levels => update({ levels }),
  setKeepGrade: keepGrade => {
    writeStored(KEEP_GRADE_KEY, keepGrade)
    update({ keepGrade })
  },
  setKeepChance: keepChance => {
    writeStored(KEEP_CHANCE_KEY, String(keepChance))
    update({ keepChance })
  },
  setGroup: group => update({ group }),
  setValuedFor: valuedFor => {
    writeStored(VALUED_FOR_KEY, JSON.stringify(valuedFor))
    update({ valuedFor })
  },
  showSimilar: ({ slotKey, setKey, mainStatKey }) =>
    update({
      view: "tidy",
      group: "all",
      slot: slotKey,
      set: setKey,
      main: mainStatKey,
      levels: "all",
    }),
  reset: () => update({ slot: null, set: null, main: null, levels: "all" }),
}))
