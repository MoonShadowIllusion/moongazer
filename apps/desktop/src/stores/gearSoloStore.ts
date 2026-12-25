// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { create } from "zustand"
import type { GearData } from "@/domain/gear"
import { askMarks, askSolo, endSolo } from "@/domain/gearAsk"
import {
  type PackedSolo,
  type SoloGear,
  type SoloMark,
  type SoloOptions,
  unpackSolo,
} from "@/domain/gearSolo"
import type { Source } from "@/domain/gearTeam"
import type { Artifact } from "@/domain/good"
import { buildsKey, keyOf, sourceOf } from "./gearKeys"

type GearSoloState = {
  /** The last character geared alone; it stays while the same one is worked out again. */
  solo: SoloGear | null
  working: boolean
  /** Why the last one failed. */
  error: string | null
  /** What the list says of each character; none while all of them are worked out. */
  marks: Readonly<Record<string, SoloMark>> | null
  /**
   * Works a character out with these pieces tried, unless it already is or is under
   * way for the same. `owner` tells whose the account is: another's last character is not kept.
   */
  work: (
    owner: string,
    account: Source,
    gear: GearData,
    character: string,
    options: SoloOptions,
    tries: readonly Artifact[],
  ) => void
  /** Works out what the list says of those characters whose builds changed, or of all of them. */
  mark: (account: Source, gear: GearData, characters: string[], options: SoloOptions) => void
  /** Drops what is under way. */
  stop: () => void
}

type Job = { key: string; stop: () => void }
/** Whose the character shown is, and what it and the one under way are for. */
let shownOwner: string | null = null
let shownFor: string | null = null
let shown: PackedSolo | null = null
let under: Job | null = null
/** The pieces asked about last: a snapshot with the same ones has them as new objects. */
let pieces: readonly Artifact[] = []
/** What the marks known are for: what they share, and each character's own builds. */
let marksFor: string | null = null
const markedFor = new Map<string, string>()
let marking: Job | null = null

/** Characters geared alone, worked out in the gear worker, the latest asked for only. */
export const useGearSoloStore = create<GearSoloState>((set, get) => ({
  solo: null,
  working: false,
  error: null,
  marks: null,
  work(owner, source, gear, character, options, tried) {
    const account = sourceOf(source)
    const { artifacts } = account
    const tries = tried.map(artifact => artifacts.indexOf(artifact)).filter(place => place >= 0)
    const key = keyOf(account, gear.kept, buildsKey(gear, character), character, options, tries)
    const isNew = artifacts !== pieces
    pieces = artifacts
    if (under?.key === key) return
    if (under) {
      under.stop()
      under = null
    }
    if (key === shownFor) {
      set({ working: false, error: null })
      if (isNew) set({ solo: shown && unpackSolo(shown, pieces) })
      return
    }
    if (owner !== shownOwner || get().solo?.member.character.key !== character) set({ solo: null })
    shownOwner = owner
    shownFor = null
    const { answer, stop } = askSolo({ account, gear, character, options, tries })
    const job = { key, stop }
    under = job
    set({ working: true, error: null })
    answer.then(
      packed => {
        if (under !== job) return
        under = null
        shownFor = key
        shown = packed ?? null
        set({ solo: shown && unpackSolo(shown, pieces), working: false })
      },
      (error: Error) => {
        if (under !== job) return
        under = null
        set({ working: false, error: error.message })
      },
    )
  },
  mark(source, gear, characters, options) {
    const account = sourceOf(source)
    const shared = keyOf(account, options, options.lend && gear.kept)
    if (shared !== marksFor) {
      marksFor = shared
      markedFor.clear()
      set({ marks: null })
    }
    const stale = characters.filter(each => markedFor.get(each) !== buildsKey(gear, each))
    const key = keyOf(
      shared,
      stale.map(each => [each, buildsKey(gear, each)]),
    )
    if (marking?.key === key) return
    marking?.stop()
    marking = null
    if (stale.length === 0) return
    const { answer, stop } = askMarks({ account, gear, characters: stale, options })
    const job = { key, stop }
    marking = job
    answer.then(
      found => {
        if (marking !== job) return
        marking = null
        for (const each of stale) markedFor.set(each, buildsKey(gear, each))
        set(({ marks }) => ({ marks: { ...marks, ...found } }))
      },
      () => {
        // The list then says nothing of them, which is as before they are worked out.
        if (marking === job) marking = null
      },
    )
  },
  stop() {
    under?.stop()
    under = null
    marking?.stop()
    marking = null
    endSolo()
    if (get().working || get().error !== null) set({ working: false, error: null })
  },
}))
