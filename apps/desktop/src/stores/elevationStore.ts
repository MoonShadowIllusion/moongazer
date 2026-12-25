// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { create } from "zustand"
import { toBackendError } from "@/lib/backend"
import {
  type Elevation,
  getElevation,
  restartElevated,
  setElevationGrant,
} from "@/lib/backend/elevation"

/** What failed: turning the grant on or off, or a restart (`on` null). */
export type ElevationError = { on: boolean | null; kind: string; message: string }

type ElevationState = {
  /** Null until read. */
  status: Elevation | null
  busy: boolean
  error: ElevationError | null
  load: () => Promise<void>
  setGrant: (on: boolean) => Promise<void>
  /** Restarts the app elevated, back on the page shown now. */
  restart: () => Promise<void>
}

export const useElevationStore = create<ElevationState>((set, get) => ({
  status: null,
  busy: false,
  error: null,
  async load() {
    try {
      set({ status: await getElevation() })
    } catch {
      // Not read: the switch stays off-limits and the in-game actions say they need it.
    }
  },
  async setGrant(on) {
    if (get().busy) return
    set({ busy: true, error: null })
    try {
      await setElevationGrant(on)
    } catch (e) {
      const { kind, message } = toBackendError(e)
      set({ error: { on, kind, message } })
    }
    await get().load()
    set({ busy: false })
  },
  async restart() {
    if (get().busy) return
    set({ busy: true, error: null })
    try {
      await restartElevated(location.hash)
    } catch (e) {
      const { kind, message } = toBackendError(e)
      set({ error: { on: null, kind, message } })
    }
    set({ busy: false })
  },
}))
