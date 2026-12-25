// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useMemo } from "react"
import { CardHeader } from "@/components/CardHeader"
import { ColumnHeader } from "@/components/ColumnHeader"
import { ClearFilters, EmptyLine, EmptyState } from "@/components/EmptyState"
import { GameIcon } from "@/components/GameIcon"
import { Notice } from "@/components/Notice"
import { Panel } from "@/components/Panel"
import { iconTone } from "@/components/RarityChip"
import { Tip } from "@/components/Tip"
import {
  FISHING_REGIONS,
  type FishingFilter,
  type FishingRegion,
  type FishingRow,
  type FishingStatus,
  type FishingView,
  fishingView,
  listedFishing,
  regionOf,
} from "@/domain/fishing"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatNumber } from "@/lib/format"
import { type SortValues, sortRows } from "@/lib/sortRows"
import { useCurrentAccount } from "@/stores/accountStore"
import { type FishingSortKey, useFishingListStore } from "@/stores/fishingListStore"
import { MaterialList } from "./FurnishingDetail"
import { AccountNotices, PageHead, progressText } from "./parts"

const t = text.fishingPage
const FILTERS: FishingFilter[] = ["todo", "ready", "done"]
const REGIONS: { id: FishingRegion; name: string }[] = [
  ...FISHING_REGIONS,
  { id: "any", name: t.anyRegion },
]
const STATUS_ORDER: FishingStatus[] = ["ready", "short", "done", "notRead"]
const STATUS_TONES: Record<FishingStatus, string> = {
  done: "text-(--ok)",
  ready: "text-(--accent-text)",
  short: "text-muted",
  notRead: "text-muted",
}
const SORT_VALUES: SortValues<FishingRow, FishingSortKey> = {
  name: r => r.name,
  type: typeText,
  region: r => REGIONS.findIndex(({ id }) => id === regionOf(r.good)),
  status: r => STATUS_ORDER.indexOf(r.status),
}

function typeText({ type }: FishingRow) {
  return type ?? t.weapon
}

/**
 * What each region's Fishing Association gives for fish: what was exchanged, what there are
 * enough fish for, and the fish still lacking for the rest.
 */
export function FishingPage() {
  const { account } = useCurrentAccount()
  const view = useMemo(() => (account ? fishingView(account) : undefined), [account])
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHead
        back
        title={t.title}
        line={
          view && [
            `${t.done} ${formatNumber(view.done)} / ${formatNumber(view.rows.length)}`,
            <Tip key="ready" content={t.readyLine} tabIndex={0}>
              {t.readyCount(view.ready)}
            </Tip>,
          ]
        }
      />
      <AccountNotices />
      {account && !view && <EmptyState>{t.notRead}</EmptyState>}
      {view && view.notRead > 0 && <Notice title={t.someNotRead(view.notRead)} />}
      {view && view.fish.length > 0 && (
        <Panel>
          <CardHeader title={t.fish}>
            <span className="text-[12px] text-muted">{t.fishNote}</span>
          </CardHeader>
          <MaterialList materials={view.fish} />
        </Panel>
      )}
      {view && <Table view={view} />}
    </div>
  )
}

function Table({ view }: { view: FishingView }) {
  const regions = useFishingListStore(s => s.regions)
  const filter = useFishingListStore(s => s.filter)
  const query = useFishingListStore(s => s.query)
  const sort = useFishingListStore(s => s.sort)
  const { setRegions, setFilter, setQuery, setSort, reset } = useFishingListStore.getState()
  const rows = sortRows(listedFishing(view, regions, filter, query), sort, SORT_VALUES)
  const allDone =
    filter.includes("todo") &&
    regions.length === 0 &&
    query.trim() === "" &&
    view.done === view.rows.length
  const sortBy = (key: FishingSortKey) => ({ key, sort, onSort: setSort })
  return (
    <Panel className="p-2">
      <table className="w-full text-[13px]">
        <thead>
          <tr>
            <ColumnHeader
              label={t.columns.item}
              sortBy={sortBy("name")}
              searchBy={{ value: query, label: t.search, onChange: setQuery }}
              count={{ shown: rows.length, total: view.rows.length }}
            />
            <ColumnHeader label={t.columns.type} sortBy={sortBy("type")} />
            <ColumnHeader
              label={t.columns.region}
              sortBy={sortBy("region")}
              filterBy={{
                picks: regions,
                all: t.allRegions,
                options: REGIONS.map(({ id, name }) => {
                  const rows = view.rows.filter(r => regionOf(r.good) === id)
                  const done = rows.filter(r => r.status === "done").length
                  return { value: id, label: `${name} ${progressText(done, rows.length)}` }
                }),
                onPick: setRegions,
              }}
            />
            <ColumnHeader label={t.columns.cost} />
            <ColumnHeader
              label={t.columns.status}
              end
              sortBy={sortBy("status")}
              filterBy={{
                picks: filter,
                all: t.filters.all,
                options: FILTERS.map(value => ({ value, label: t.filters[value] })),
                onPick: setFilter,
              }}
            />
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <Good key={row.good.key} row={row} />
          ))}
        </tbody>
      </table>
      {rows.length === 0 && (
        <EmptyLine
          action={allDone ? undefined : <ClearFilters onPress={reset} />}
          className="border-border border-t px-3"
        >
          {allDone ? t.allDone : t.noMatch}
        </EmptyLine>
      )}
    </Panel>
  )
}

function Good({ row }: { row: FishingRow }) {
  const { good, status, had } = row
  const done = status === "done"
  return (
    <tr className={cn("border-border border-t", done && "text-muted")}>
      <td className="px-3 py-1.5">
        <span className="flex min-w-[150px] items-center gap-2">
          <GameIcon
            icon={row.icon}
            label={row.name}
            className={cn("size-8 flex-none rounded-[6px] text-[13px]", iconTone(row.rarity))}
          />
          <span className="font-normal">{row.name}</span>
        </span>
      </td>
      <td className="break-keep px-3 py-1.5">{typeText(row)}</td>
      <td className="whitespace-nowrap px-3 py-1.5">
        {REGIONS.find(({ id }) => id === regionOf(good))?.name}
      </td>
      <td className="px-3 py-1.5">
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
          {row.fish.map(fish => (
            <Fish key={fish.key} fish={fish} done={done} />
          ))}
        </ul>
      </td>
      <td className="whitespace-nowrap px-3 py-1.5 text-right">
        <span className="flex flex-col">
          <span className={STATUS_TONES[status]}>{t.status[status]}</span>
          {good.limit > 1 && had !== undefined && (
            <span className="text-[12px] text-muted tabular">
              {done
                ? `${formatNumber(had)} / ${formatNumber(good.limit)}`
                : t.progress(had, good.limit)}
            </span>
          )}
        </span>
      </td>
    </tr>
  )
}

/** A fish with the bag's count against what one exchange takes; only the latter once done. */
function Fish({ fish, done }: { fish: FishingRow["fish"][number]; done: boolean }) {
  const { icon, name, need, have } = fish
  return (
    <li className="flex items-center gap-1.5 tabular">
      <GameIcon icon={icon} label={name} className={cn("size-7 rounded-[6px]", iconTone(1))} />
      {done || have === undefined ? (
        <span>×{formatNumber(need)}</span>
      ) : (
        <span>
          <span className={cn(have < need && "text-(--err)")}>{formatNumber(have)}</span>
          <span className="text-muted"> / {formatNumber(need)}</span>
        </span>
      )}
    </li>
  )
}
