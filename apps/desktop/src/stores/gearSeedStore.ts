// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { create } from "zustand"
import type { GearData } from "@/domain/gear"
import { askSeeds, endSeeds } from "@/domain/gearAsk"
import { type CharacterSeeds, type PackedSeeds, unpackSeeds } from "@/domain/gearSeeds"
import type { Source } from "@/domain/gearTeam"
import type { Artifact } from "@/domain/good"
import { buildsKey, keyOf, sourceOf } from "./gearKeys"

type GearSeedState = {
  /** Whose account the answers are for. */
  owner: string | null
  /** The pieces worth levelling by character key; an old answer stays until the next. */
  found: ReadonlyMap<string, CharacterSeeds>
  /** The characters whose answer is for the account and the builds as they are now. */
  ready: ReadonlySet<string>
  working: boolean
  /** Why the last one failed, which ends the rest. */
  error: string | null
  /**
   * Works these characters out one after the other, `first` before the rest, those already worked
   * out left out. `owner` tells whose the account is: another's answers are not kept.
   */
  work: (
    owner: string,
    account: Source,
    gear: GearData,
    characters: readonly string[],
    first?: string,
  ) => void
  /** Drops what is under way and what is still to come. */
  stop: () => void
}

/** What the answers have in common: the account, but for locks and stars, which change none. */
let sharedFor: string | null = null
let pieces: readonly Artifact[] = []
/** By character key: the builds its answer is for, and the answer, none without a score. */
const answers = new Map<string, { key: string; packed: PackedSeeds | null }>()
let asked: { account: Source; gear: GearData; characters: readonly string[] } | null = null
let under: { character: string; key: string; stop: () => void } | null = null

/** The pieces worth levelling for each character, worked out one by one in the gear worker. */
export const useGearSeedStore = create<GearSeedState>((set, get) => {
  const isReady = (character: string) =>
    asked !== null && answers.get(character)?.key === buildsKey(asked.gear, character)
  function next() {
    if (under || !asked) return
    const { account, gear, characters } = asked
    const character = characters.find(each => !isReady(each))
    if (character === undefined) {
      if (get().working) set({ working: false })
      return
    }
    const key = buildsKey(gear, character)
    const { answer, stop } = askSeeds({ account, gear, character })
    const job = { character, key, stop }
    under = job
    set({ working: true, error: null })
    answer.then(
      packed => {
        if (under !== job) return
        under = null
        answers.set(character, { key, packed })
        const found = new Map(get().found)
        if (packed) found.set(character, unpackSeeds(packed, pieces))
        else found.delete(character)
        set({ found, ready: new Set(get().ready).add(character) })
        next()
      },
      (error: Error) => {
        if (under !== job) return
        under = null
        asked = null
        set({ working: false, error: error.message })
      },
    )
  }
  function drop() {
    under?.stop()
    under = null
  }
  return {
    owner: null,
    found: new Map(),
    ready: new Set(),
    working: false,
    error: null,
    work(owner, source, gear, characters, first) {
      const account = sourceOf(source)
      const { artifacts } = account
      const unlocked = artifacts.map(({ lock, astralMark, ...artifact }) => artifact)
      const shared = keyOf({ ...account, artifacts: unlocked })
      if (owner !== get().owner) set({ owner, found: new Map() })
      if (shared !== sharedFor) {
        drop()
        answers.clear()
      }
      sharedFor = shared
      if (artifacts !== pieces) {
        // The same pieces in a new snapshot are new objects, which the page goes by.
        const found = new Map(get().found)
        for (const [character, { packed }] of answers) {
          if (packed) found.set(character, unpackSeeds(packed, artifacts))
        }
        set({ found })
      }
      pieces = artifacts
      const rest = characters.filter(each => each !== first)
      asked = { account, gear, characters: first === undefined ? rest : [first, ...rest] }
      if (under && under.key !== buildsKey(gear, under.character)) drop()
      set({ ready: new Set(characters.filter(isReady)), error: null })
      next()
    },
    stop() {
      drop()
      asked = null
      endSeeds()
      if (get().working || get().error !== null) set({ working: false, error: null })
    },
  }
})
