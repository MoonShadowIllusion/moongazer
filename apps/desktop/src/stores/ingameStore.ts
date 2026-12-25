// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { create } from "zustand"
import type { Artifact } from "@/domain/good"
import { bagOrder } from "@/domain/ingame"
import { toBackendError } from "@/lib/backend"
import {
  type IngameFinished,
  ingameCancel,
  ingameLock,
  type LockTarget,
} from "@/lib/backend/ingame"

/** A job on locks or stars: what to do and the data it goes by. */
export type LockJob = {
  uid: number
  lock: boolean
  order: string[]
  /** Every artifact the bag lists. */
  total: number
  targets: LockTarget[]
  /** Only selects the one target in the bag (its `lock` null), as the dialog says. */
  locate?: boolean
}

type IngameState = {
  /** The artifacts page picks pieces to lock. */
  picking: boolean
  /** Picked pieces by guid. */
  picked: ReadonlySet<string>
  /** Asked for and waiting on the user's go-ahead. */
  asked: LockJob | null
  running: boolean
  /** Targets done in the job running or last run. */
  done: number
  finished: IngameFinished | null
  /** Why the job did not start. */
  startError: { kind: string; message: string } | null
  setPicking: (picking: boolean) => void
  toggle: (guid: string) => void
  pick: (guids: readonly string[]) => void
  clearPicked: () => void
  ask: (job: LockJob) => void
  close: () => void
  start: () => Promise<void>
  stop: () => Promise<void>
  /** From the backend's events. */
  noteDone: () => void
  noteFinished: (finished: IngameFinished) => void
}

export const useIngameStore = create<IngameState>((set, get) => ({
  picking: false,
  picked: new Set(),
  asked: null,
  running: false,
  done: 0,
  finished: null,
  startError: null,
  setPicking(picking) {
    set(picking ? { picking } : { picking, picked: new Set() })
  },
  toggle(guid) {
    const picked = new Set(get().picked)
    if (!picked.delete(guid)) picked.add(guid)
    set({ picked })
  },
  pick(guids) {
    set({ picked: new Set([...get().picked, ...guids]) })
  },
  clearPicked() {
    set({ picked: new Set() })
  },
  ask(job) {
    if (get().running) return
    set({ asked: job, done: 0, finished: null, startError: null })
  },
  close() {
    if (get().running) return
    set({ asked: null, finished: null, startError: null })
  },
  async start() {
    const job = get().asked
    if (!job || get().running) return
    set({ running: true, done: 0, finished: null, startError: null })
    try {
      await ingameLock(job.uid, job.order, job.total, job.targets)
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

/** Asks for a job on one of the account's `artifacts`: its lock, its star, or only to find it. */
export function askPiece(uid: number, artifacts: readonly Artifact[], target: LockTarget) {
  useIngameStore.getState().ask({
    uid,
    lock: target.lock === true,
    order: bagOrder(artifacts),
    total: artifacts.length,
    targets: [target],
    locate: target.lock === null && target.star === undefined,
  })
}
