// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { create } from "zustand"
import { launchButtonState } from "@/domain/gameClient"
import { text } from "@/i18n"
import { toBackendError } from "@/lib/backend"
import {
  type Action,
  type Client,
  configureGame,
  GAME_FILES,
  type LauncherStatus,
  launcherStatus,
  launchGame,
  resetCorruptLauncher,
  setStarward,
} from "@/lib/backend/launcher"

const t = text.launcher

function reason(e: unknown, client: Client) {
  const error = toBackendError(e)
  switch (error.kind) {
    case "invalidGame":
      return t.invalid(GAME_FILES[client])
    case "running":
      return t.running
    case "scanFailed":
      return t.scanFailed
    case "changed":
      return t.changed
    case "storage":
      return t.storage
    default:
      return text.withReason(t.failed, error.message)
  }
}

type LauncherState = {
  status: LauncherStatus | null
  loadError: "storage" | "corrupt" | null
  editing: boolean
  launching: Client | null
  repair: Client | null
  error: string | null
  starwardWarning: boolean
  toggleStarward: (enabled: boolean) => Promise<void>
  refresh: () => Promise<void>
  resetCorrupt: () => Promise<void>
  configure: (client: Client, action: Action) => Promise<boolean>
  launch: (client: Client) => Promise<void>
  closeRepair: () => void
}

/** The running state is independent of the selected account. */
export function hasGameClock({ status, loadError }: LauncherState) {
  return (
    !loadError &&
    status !== null &&
    status.startedAt !== null &&
    launchButtonState(status, null) === "running"
  )
}

let reads = 0
let attempt = 0
let timeout: ReturnType<typeof setTimeout> | undefined

export const useLauncherStore = create<LauncherState>((set, get) => ({
  status: null,
  loadError: null,
  editing: false,
  launching: null,
  repair: null,
  error: null,
  starwardWarning: false,
  async toggleStarward(enabled) {
    const { status, editing, launching, loadError } = get()
    if (editing || launching || loadError || !status?.starwardAvailable) return
    set({ editing: true, error: null })
    try {
      await setStarward(enabled)
      await get().refresh()
    } catch {
      set({ error: t.storage })
    } finally {
      set({ editing: false })
    }
  },
  async refresh() {
    const read = ++reads
    try {
      const status = await launcherStatus()
      if (read !== reads) return
      set({ status, loadError: null })
      if (status.running) {
        ++attempt
        clearTimeout(timeout)
        set({ launching: null, repair: null })
      }
    } catch (e) {
      if (read === reads)
        set({ loadError: toBackendError(e).kind === "corrupt" ? "corrupt" : "storage" })
    }
  },
  async resetCorrupt() {
    if (get().loadError !== "corrupt" || get().editing) return
    set({ editing: true })
    try {
      await resetCorruptLauncher()
      await get().refresh()
    } catch {
      set({ error: t.storage })
    } finally {
      set({ editing: false })
    }
  },
  async configure(client, action) {
    if (get().editing || get().launching) return false
    set({ editing: true, error: null })
    try {
      const changed = await configureGame(client, action)
      if (changed) await get().refresh()
      return changed
    } catch (e) {
      set({ error: reason(e, client) })
      if (toBackendError(e).kind === "changed" || action.kind === "answer") await get().refresh()
      return false
    } finally {
      set({ editing: false })
    }
  },
  async launch(client) {
    if (get().launching || get().editing || get().status?.running !== false) return
    const id = ++attempt
    set({ launching: client, repair: null, error: null })
    try {
      const outcome = await launchGame(client)
      if (outcome === "starwardFailed") set({ starwardWarning: true })
      // A quick exit or a failed start must not leave the button busy forever.
      if (attempt === id) {
        timeout = setTimeout(async () => {
          if (attempt !== id) return
          await get().refresh()
          if (attempt === id) set({ launching: null, error: t.timeout })
        }, 15000)
      }
    } catch (e) {
      if (attempt !== id) return
      const { kind } = toBackendError(e)
      set({ launching: null })
      if (kind === "invalidGame") set({ repair: client })
      else if (kind !== "cancelled") set({ error: reason(e, client) })
      if (kind === "running") await get().refresh()
    }
  },
  closeRepair() {
    set({ repair: null, error: null })
  },
}))
