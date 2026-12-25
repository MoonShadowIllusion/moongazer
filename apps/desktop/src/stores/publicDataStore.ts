// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useEffect } from "react"
import { create } from "zustand"
import { BUNDLED_PRESETS, setPresets } from "@/domain/gear"
import { presetsFrom } from "@/domain/gearPresets"
import {
  type Dataset,
  type Guides,
  type Locations,
  onManifestCheck,
  publicIndex,
} from "@/lib/backend/publicData"
import { useVisible } from "@/lib/useVisible"

const RETRY = 5 * 60 * 1000
type State = {
  check: number
  markers: Locations
  guides: Guides
  /** The version of the default gear builds gone by; domain/gear.ts holds them. */
  presets: string
  reading: Record<Dataset, boolean>
  failed: Record<Dataset, boolean>
  load: (kind: Dataset, check?: number) => Promise<void>
}

const lastCheck = { spincrystals: -1, characters: -1, gear: -1 }
const nextRead = { spincrystals: 0, characters: 0, gear: 0 }

type Held = Pick<State, "markers" | "guides" | "presets">
const isHeld = (kind: Dataset, { markers, guides, presets }: Held) =>
  kind === "gear"
    ? presets !== BUNDLED_PRESETS.version
    : Object.keys(kind === "spincrystals" ? markers : guides).length > 0

/** What an index changes; the default gear builds are gone by at once. */
function taken(index: NonNullable<Awaited<ReturnType<typeof publicIndex>>>): Partial<Held> {
  if (!("gear" in index)) return index
  const presets = presetsFrom(index.gear)
  setPresets(presets)
  return { presets: presets.version }
}

/** The indexes are public. Changing the active account does not invalidate any. */
export const usePublicDataStore = create<State>((set, get) => ({
  check: 0,
  markers: {},
  guides: {},
  presets: BUNDLED_PRESETS.version,
  reading: { spincrystals: false, characters: false, gear: false },
  failed: { spincrystals: false, characters: false, gear: false },
  load: async (kind, check = get().check) => {
    if (typeof document !== "undefined" && document.hidden) return
    if (get().reading[kind] || (lastCheck[kind] === check && Date.now() < nextRead[kind])) return
    set(s => ({ reading: { ...s.reading, [kind]: true } }))
    lastCheck[kind] = check
    try {
      if (!isHeld(kind, get())) {
        const cached = await publicIndex(kind, false)
        if (cached) set(taken(cached))
      }
      if (typeof document !== "undefined" && document.hidden) {
        lastCheck[kind] = -1
        return
      }
      const index = await publicIndex(kind, true)
      if (index) set(taken(index))
      set(s => ({ failed: { ...s.failed, [kind]: false } }))
    } catch {
      set(s => ({ failed: { ...s.failed, [kind]: true } }))
    } finally {
      nextRead[kind] = Date.now() + RETRY
      set(s => ({ reading: { ...s.reading, [kind]: false } }))
    }
  },
}))

/** Keep checks made in the tray separate from demand for a particular index. */
export function watchPublicData() {
  void onManifestCheck(() => {
    usePublicDataStore.setState(s => ({ check: s.check + 1 }))
  }).catch(() => {
    // The next visit can still read the manifest directly through the backend.
    usePublicDataStore.setState({ failed: { spincrystals: true, characters: true, gear: true } })
  })
}

export function usePublicIndex(kind: Dataset, enabled: boolean) {
  const visible = useVisible()
  const check = usePublicDataStore(s => s.check)
  const reading = usePublicDataStore(s => s.reading[kind])
  const failed = usePublicDataStore(s => s.failed[kind])
  useEffect(() => {
    // A new manifest can arrive during the first download. Recheck when it
    // finishes, but only if the page is still visible and still needs the index.
    if (!enabled || !visible || reading) return
    const load = () => void usePublicDataStore.getState().load(kind, check)
    load()
    if (!failed) return
    const timer = setInterval(load, RETRY)
    return () => clearInterval(timer)
  }, [kind, enabled, visible, reading, failed, check])
}
