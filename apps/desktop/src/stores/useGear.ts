// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useEffect, useMemo } from "react"
import { EMPTY_GEAR, type GearData } from "@/domain/gear"
import { useCurrentSnapshot } from "@/stores/accountStore"
import { useGearStore } from "@/stores/gearStore"
import { usePublicDataStore } from "@/stores/publicDataStore"

/**
 * The builds of the account shown, read the first time a page asks: those of no account, and
 * what stands for them while they are read, are the empty ones. Another object once the default
 * builds change, which characters without builds of their own go by.
 */
export function useGear(): GearData {
  const uid = useCurrentSnapshot().snapshot?.uid ?? null
  const data = useGearStore(s => (s.uid === uid ? s.data : EMPTY_GEAR))
  useEffect(() => {
    // Without a UID as well: the store must not go on holding the account shown before.
    void useGearStore.getState().load(uid)
  }, [uid])
  const presets = usePublicDataStore(s => s.presets)
  // biome-ignore lint/correctness/useExhaustiveDependencies: made anew for other default builds
  return useMemo(() => ({ ...data }), [data, presets])
}
