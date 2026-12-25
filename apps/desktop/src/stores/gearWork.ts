// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { create } from "zustand"
import { currentPresets, type GearData } from "@/domain/gear"
import type { Source } from "@/domain/gearTeam"
import type { Asked } from "@/lib/worker"

type Question = { account: Source; gear: GearData }

type GearWorkState<Q, R> = {
  /** Whose account the answer is for. */
  owner: string | null
  /** The last answer; none before the first. It stays while the next is worked out. */
  result: R | null
  /** Whether `result` is being replaced, or the first is worked out. */
  working: boolean
  /** Why the last one failed; the answer before it stays. */
  error: string | null
  /**
   * Works a question out, unless it already is or is under way for the same. `owner` says whose the
   * answer is: another's is not left standing meanwhile.
   */
  work: (owner: string, question: Q) => void
  /** Drops what is under way. */
  stop: () => void
}

/** What changes no answer: what a build is called, the parties saved, and the marks. */
const NO_MATTER = new Set(["name", "parties", "marks"])

/** A store for one kind of question to the gear worker, the latest asked for only. */
export function createGearWork<Q extends Question, A, R>(
  ask: (question: Q) => Asked<A>,
  read: (answer: A, artifacts: Source["artifacts"]) => R,
) {
  /** What the answer shown, and the one under way, are for. */
  let shownFor: string | null = null
  let under: { key: string; stop: () => void } | null = null

  return create<GearWorkState<Q, R>>((set, get) => ({
    owner: null,
    result: null,
    working: false,
    error: null,
    work(owner, asked) {
      const { characters, weapons, artifacts, travelerGains } = asked.account
      const question = { ...asked, account: { characters, weapons, artifacts, travelerGains } }
      // By content: auto sync saves snapshots with the same characters, weapons and artifacts.
      const key = JSON.stringify([question, currentPresets().version], (name, value) =>
        NO_MATTER.has(name) ? undefined : value,
      )
      const isOther = owner !== get().owner
      if (isOther) set({ owner })
      if (under?.key === key) return
      get().stop()
      if (key === shownFor) return
      if (isOther) set({ result: null })
      shownFor = null
      const { answer, stop } = ask(question)
      const job = { key, stop }
      under = job
      set({ working: true, error: null })
      answer.then(
        found => {
          if (under !== job) return
          under = null
          shownFor = key
          set({ result: read(found, artifacts), working: false })
        },
        (error: Error) => {
          if (under !== job) return
          under = null
          set({ working: false, error: error.message })
        },
      )
    },
    stop() {
      under?.stop()
      under = null
      if (get().working || get().error !== null) set({ working: false, error: null })
    },
  }))
}
