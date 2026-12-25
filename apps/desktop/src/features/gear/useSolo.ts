// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useEffect, useMemo } from "react"
import type { Account } from "@/domain/account"
import type { GearData } from "@/domain/gear"
import type { Artifact } from "@/domain/good"
import { travelerGains } from "@/domain/travelerGains"
import { useGearSoloStore } from "@/stores/gearSoloStore"
import { useGearViewStore } from "@/stores/gearViewStore"
import { useWorking } from "./useWorking"

export type GearProps = {
  account: Account
  gear: GearData
  /** Whose the account is; a snapshot's own when it does not say. */
  owner: string
}

/** No pieces tried: always the same list, so that nothing is asked for again. */
export const NO_TRIES: readonly Artifact[] = []

/**
 * A character geared alone as the page's options say, with these pieces tried: the last one worked
 * out, while the next is; none before the first.
 */
export function useSolo(
  { account, gear, owner }: GearProps,
  characterKey: string | undefined,
  tries = NO_TRIES,
) {
  const lend = useGearViewStore(s => s.lend)
  const expected = useGearViewStore(s => s.expected)
  const solo = useGearSoloStore(s => s.solo)
  const working = useGearSoloStore(s => s.working)
  const error = useGearSoloStore(s => s.error)
  useEffect(() => {
    if (characterKey === undefined) return
    const source = { ...account, travelerGains: travelerGains(account) }
    const options = { lend, expected }
    useGearSoloStore.getState().work(owner, source, gear, characterKey, options, tries)
  }, [account, gear, owner, characterKey, lend, expected, tries])
  useWorking(working, error)
  return {
    solo: solo?.member.character.key === characterKey ? solo : null,
    stale: working || error !== null,
  }
}

/**
 * What a character comes to geared alone, of the pieces no one wears and its own, as told beside
 * everyone's; what the list of characters worked out serves, and no key asks for nothing.
 */
export function useAlone(props: GearProps, characterKey: string | undefined) {
  const keys = useMemo(() => (characterKey === undefined ? [] : [characterKey]), [characterKey])
  const marks = useMarks(props, keys, false)
  return characterKey === undefined ? undefined : marks?.[characterKey]
}

/** What the list says of these characters; none while they are worked out. */
export function useMarks({ account, gear }: GearProps, characterKeys: string[], lend: boolean) {
  const expected = useGearViewStore(s => s.expected)
  useEffect(() => {
    const source = { ...account, travelerGains: travelerGains(account) }
    useGearSoloStore.getState().mark(source, gear, characterKeys, { lend, expected })
  }, [account, gear, characterKeys, lend, expected])
  return useGearSoloStore(s => s.marks)
}
