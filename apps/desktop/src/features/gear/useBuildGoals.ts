// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useEffect, useState } from "react"
import type { Account } from "@/domain/account"
import type { GearData } from "@/domain/gear"
import { askGoals } from "@/domain/gearAsk"
import type { BuildGoals } from "@/domain/gearTeamSearch"
import { travelerGains } from "@/domain/travelerGains"
import { useGearViewStore } from "@/stores/gearViewStore"

/** What a character's builds go by, from the gear worker; none until it is known. */
export function useBuildGoals(account: Account, gear: GearData, character: string | undefined) {
  const expected = useGearViewStore(s => s.expected)
  const [known, setKnown] = useState<{ character: string; goals: BuildGoals } | null>(null)
  useEffect(() => {
    if (character === undefined) return
    const { characters, weapons, artifacts } = account
    const { answer, stop } = askGoals({
      account: { characters, weapons, artifacts, travelerGains: travelerGains(account) },
      gear,
      character,
      options: { fromOthers: false, expected },
    })
    answer.then(
      goals => setKnown({ character, goals }),
      // The builds then show without what they go by, which can still be changed later.
      () => setKnown(null),
    )
    return stop
  }, [account, gear, character, expected])
  return known?.character === character ? known?.goals : undefined
}
