// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { type ReactNode, useMemo } from "react"
import { EmptyState } from "@/components/EmptyState"
import { Panel } from "@/components/Panel"
import type { Account } from "@/domain/account"
import { wielderKey } from "@/domain/builds"
import type { GearData } from "@/domain/gear"
import { gearable } from "@/domain/gearTeam"
import type { Character } from "@/domain/good"
import { text } from "@/i18n"
import { type RailTab, useGearViewStore } from "@/stores/gearViewStore"
import { CharacterHead } from "./CharacterHead"
import { Rail, type RailMark } from "./Rail"
import type { StatusOption } from "./RailFilter"
import { tableOf } from "./values"

/** The characters that can be geared, by key, in the lists' order. */
export function useGearKeys(account: Account, gear: GearData) {
  return useMemo(() => {
    const able = new Set(gearable(account, gear).map(({ character }) => character.key))
    return tableOf(account, gear)
      .wearers.map(({ character }) => character.key)
      .filter(key => able.has(key))
  }, [account, gear])
}

/** The character shown beside a list: the one picked, any Traveler for another, else the first. */
export const shownOf = (keys: readonly string[], picked: string | null) =>
  keys.find(key => key === picked) ??
  keys.find(key => picked !== null && wielderKey(key) === wielderKey(picked)) ??
  keys[0]

type Props = {
  tab: RailTab
  /** What the tab is for. */
  line: string
  account: Account
  characterKeys: readonly string[]
  statuses: readonly Omit<StatusOption, "count">[]
  marks: ReadonlyMap<string, RailMark> | undefined
  /** What the tab says of the character shown, under its name. */
  render: (character: Character) => ReactNode
}

/** A tab for one character at a time: the list of them, and the one picked beside it. */
export function CharacterTab(props: Props) {
  const { tab, line, account, characterKeys, statuses, marks, render } = props
  const picked = useGearViewStore(s => s.character)
  const shown = shownOf(characterKeys, picked)
  const character = account.characters.find(({ key }) => key === shown)
  if (!character) return <EmptyState>{text.gear.noWearers}</EmptyState>
  return (
    <>
      <p className="text-[12px] text-muted">{line}</p>
      <div className="grid items-start gap-4 min-[900px]:grid-cols-[180px_minmax(0,1fr)] min-[1180px]:grid-cols-[200px_minmax(0,1fr)]">
        <Rail
          tab={tab}
          characterKeys={characterKeys}
          shownKey={character.key}
          statuses={statuses}
          marks={marks}
        />
        <Panel className="min-w-0">
          <CharacterHead account={account} character={character} />
          {render(character)}
        </Panel>
      </div>
    </>
  )
}
