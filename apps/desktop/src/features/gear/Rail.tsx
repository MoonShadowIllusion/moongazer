// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { type ReactNode, useMemo } from "react"
import { ClearFilters } from "@/components/EmptyState"
import { Panel } from "@/components/Panel"
import { SearchBox } from "@/components/SearchBox"
import { Tip } from "@/components/Tip"
import { characterData } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { type RailTab, useGearViewStore } from "@/stores/gearViewStore"
import { Face } from "./Face"
import { RailFilter, type StatusOption } from "./RailFilter"
import { type RailStatus, railRows } from "./railRows"

const t = text.gear.rail

/** What a tab says of a character, and the mark at the end of its row. */
export type RailMark = RailStatus & { mark: ReactNode }

type Props = {
  tab: RailTab
  /** The characters, in the list's order. */
  characterKeys: readonly string[]
  /** The one shown beside the list. */
  shownKey: string
  statuses: readonly Omit<StatusOption, "count">[]
  /** None while they are worked out. */
  marks: ReadonlyMap<string, RailMark> | undefined
}

/** The list of characters beside a tab for one of them, with its search and filters. */
export function Rail({ tab, characterKeys, shownKey, statuses, marks }: Props) {
  const filters = useGearViewStore(s => s.rail)
  const status = useGearViewStore(s => s.status[tab])
  const { setRail, setCharacter, resetRail } = useGearViewStore.getState()
  const people = useMemo(
    () => characterKeys.map(key => ({ key, ...characterData(key) })),
    [characterKeys],
  )
  const { matching, shown } = railRows(people, filters, status, marks)
  return (
    <Panel className="gap-1.5 px-2 py-2 min-[900px]:sticky min-[900px]:top-4">
      <SearchBox
        value={filters.query}
        label={t.search}
        onChange={query => setRail({ query })}
        className="w-auto"
      />
      <RailFilter
        tab={tab}
        shown={shown.length}
        total={people.length}
        statuses={statuses.map(option => ({
          ...option,
          count: marks && matching.filter(({ key }) => marks.get(key)?.status === option.id).length,
        }))}
      />
      {shown.length === 0 ? (
        <div className="flex flex-col items-start gap-2 p-2 text-[13px] text-muted">
          <p>{t.none}</p>
          <ClearFilters onPress={() => resetRail(tab)} />
        </div>
      ) : (
        <ul
          aria-label={t.list}
          className="flex max-h-[240px] flex-col overflow-y-auto min-[900px]:max-h-[calc(100vh-280px)]"
        >
          {shown.map(({ key, name }) => (
            <li key={key}>
              <button
                type="button"
                aria-current={key === shownKey || undefined}
                onClick={() => setCharacter(key)}
                className={cn(
                  "flex w-full cursor-pointer items-center gap-2 rounded-[8px] px-1.5 py-1 text-left transition-colors duration-150 hover:bg-default focus-visible:outline-2 focus-visible:outline-(--focus) focus-visible:-outline-offset-2 motion-reduce:transition-none",
                  key === shownKey && "bg-(--accent-soft) hover:bg-(--accent-soft)",
                )}
              >
                <Face characterKey={key} className="size-8 text-[12px]" />
                <Tip whenCut content={name} className="min-w-0 flex-1 truncate text-[13px]">
                  {name}
                </Tip>
                {marks?.get(key)?.mark}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
