// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { create } from "zustand"
import type { EquipJob } from "@/domain/ingameEquip"
import { toBackendError } from "@/lib/backend"
import { type IngameFinished, ingameCancel, ingameEquip } from "@/lib/backend/ingame"

type EquipState = {
  /** Asked for and waiting on the user's go-ahead, done in this order. */
  asked: EquipJob[] | null
  running: boolean
  /** Pieces put on in the job running or last run. */
  done: number
  finished: IngameFinished | null
  /** Why the job did not start. */
  startError: { kind: string; message: string } | null
  ask: (jobs: EquipJob[]) => void
  close: () => void
  start: () => Promise<void>
  stop: () => Promise<void>
  /** From the backend's events. */
  noteDone: () => void
  noteFinished: (finished: IngameFinished) => void
}

/** Putting characters' artifacts on in the game. */
export const useEquipStore = create<EquipState>((set, get) => ({
  asked: null,
  running: false,
  done: 0,
  finished: null,
  startError: null,
  ask(jobs) {
    if (get().running || jobs.length === 0) return
    set({ asked: jobs, done: 0, finished: null, startError: null })
  },
  close() {
    if (get().running) return
    set({ asked: null, finished: null, startError: null })
  },
  async start() {
    const jobs = get().asked
    const first = jobs?.[0]
    if (!jobs || !first || get().running) return
    set({ running: true, done: 0, finished: null, startError: null })
    try {
      await ingameEquip(first.uid, jobs)
    } catch (e) {
      const { kind, message } = toBackendError(e)
      set({ running: false, startError: { kind, message } })
    }
  },
  async stop() {
    try {
      await ingameCancel()
    } catch {
      // The job ends on its own anyway: the user can stop it in the game too.
    }
  },
  noteDone() {
    set({ done: get().done + 1 })
  },
  noteFinished(finished) {
    set({ running: false, finished })
  },
}))
