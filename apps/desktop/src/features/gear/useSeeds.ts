// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useEffect } from "react"
import { travelerGains } from "@/domain/travelerGains"
import { useGearSeedStore } from "@/stores/gearSeedStore"
import { useGearViewStore } from "@/stores/gearViewStore"
import type { GearProps } from "./useSolo"

/**
 * Has the pieces worth levelling worked out for these characters, `first` before the others. Asked
 * for again on the way back from another tab, which may have stopped it with this one still there.
 */
export function useSeeds(
  { account, gear, owner }: GearProps,
  characterKeys: readonly string[],
  first?: string,
) {
  const isShown = useGearViewStore(s => s.view === "seeds" || s.view === "tidy")
  useEffect(() => {
    if (!isShown) return
    const source = { ...account, travelerGains: travelerGains(account) }
    useGearSeedStore.getState().work(owner, source, gear, characterKeys, first)
  }, [account, gear, owner, characterKeys, first, isShown])
}
