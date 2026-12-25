// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useMemo } from "react"
import { ColumnHeader } from "@/components/ColumnHeader"
import { ClearFilters, EmptyLine } from "@/components/EmptyState"
import { Notice } from "@/components/Notice"
import { Panel } from "@/components/Panel"
import { StatTile } from "@/components/StatTile"
import {
  listedSpincrystals,
  SPINCRYSTAL_AREAS,
  SPINCRYSTALS,
  type SpincrystalRow,
  type SpincrystalStatus,
  type SpincrystalView,
  spincrystalView,
} from "@/domain/spincrystals"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatNumber } from "@/lib/format"
import { type SortValues, sortRows } from "@/lib/sortRows"
import { useCurrentAccount } from "@/stores/accountStore"
import { usePublicDataStore, usePublicIndex } from "@/stores/publicDataStore"
import { type SpincrystalSortKey, useRealmListStore } from "@/stores/realmListStore"
import { AccountNotices, PageHead, progressText } from "./parts"
import { SpincrystalMapButton } from "./SpincrystalMapButton"

const t = text.spincrystalPage
const STATUSES: SpincrystalStatus[] = ["placed", "bag", "none"]
const SORT_VALUES: SortValues<SpincrystalRow, SpincrystalSortKey> = {
  label: r => r.info.id,
  song: r => r.info.song,
  hint: r => r.info.hint,
  status: r => STATUSES.indexOf(r.status),
}

/** The spincrystals by area: which are in the realm, which wait in the bag and where the rest are. */
export function SpincrystalsPage() {
  const { account } = useCurrentAccount()
  usePublicIndex("spincrystals", !!account)
  const markers = usePublicDataStore(s => s.markers)
  const view = useMemo(
    () => (account ? spincrystalView(account, markers) : undefined),
    [account, markers],
  )
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHead back title={t.title}>
        {view && <Stats view={view} />}
      </PageHead>
      <AccountNotices />
      {view && !view.realmRead && <Notice title={t.realmNote} />}
      {view && <Table view={view} />}
    </div>
  )
}

function Stats({ view }: { view: SpincrystalView }) {
  const total = SPINCRYSTALS.length
  const had = view.placed + view.bag
  return (
    <>
      <StatTile label={t.had} value={had} of={total} bar={total > 0 ? had / total : 0} />
      <StatTile
        label={t.placed}
        value={view.realmRead ? formatNumber(view.placed) : t.notPlacedRead}
        tip={t.placedLine}
      />
      <StatTile label={t.bag} value={view.bag} tip={t.bagLine} />
    </>
  )
}

const STATUS_TONES: Record<string, string> = {
  placed: "text-(--ok)",
  bag: "text-(--warn)",
  none: "text-muted",
}

function Table({ view }: { view: SpincrystalView }) {
  const areas = useRealmListStore(s => s.areas)
  const filter = useRealmListStore(s => s.filter)
  const query = useRealmListStore(s => s.crystalQuery)
  const sort = useRealmListStore(s => s.crystalSort)
  const rows = sortRows(listedSpincrystals(view, areas, filter, query), sort, SORT_VALUES)
  const sortBy = (key: SpincrystalSortKey) => ({
    key,
    sort,
    onSort: useRealmListStore.getState().setCrystalSort,
  })
  return (
    <Panel className="p-2">
      <table className="w-full text-[13px]">
        <thead>
          <tr>
            <ColumnHeader
              label={t.columns.label}
              sortBy={sortBy("label")}
              searchBy={{
                value: query,
                label: t.search,
                onChange: useRealmListStore.getState().setCrystalQuery,
              }}
              count={{ shown: rows.length, total: view.rows.length }}
            />
            <ColumnHeader label={t.columns.song} sortBy={sortBy("song")} />
            <ColumnHeader
              label={t.columns.hint}
              sortBy={sortBy("hint")}
              filterBy={{
                title: t.areas,
                picks: areas,
                all: t.allAreas,
                options: SPINCRYSTAL_AREAS.map(({ id, name }) => {
                  const rows = view.rows.filter(r => r.info.area === id)
                  const had = rows.filter(r => r.status !== "none").length
                  return { value: id, label: `${name} ${progressText(had, rows.length)}` }
                }),
                onPick: useRealmListStore.getState().setAreas,
              }}
            />
            <ColumnHeader
              label={t.columns.status}
              end
              sortBy={sortBy("status")}
              filterBy={{
                picks: filter,
                all: t.filters.all,
                options: STATUSES.map(value => ({ value, label: t.filters[value] })),
                onPick: useRealmListStore.getState().setFilter,
              }}
            />
          </tr>
        </thead>
        <tbody>
          {rows.map(({ info, markers, status }) => (
            <tr
              key={info.id}
              className={cn("border-border border-t", status === "placed" && "text-muted")}
            >
              <td className="px-3 py-1.5 tabular">{info.label}</td>
              <td className="px-3 py-1.5">{info.song ?? text.number.missing}</td>
              <td className="px-3 py-1.5 text-muted">
                <span className="flex items-center gap-1">
                  <span>{info.hint ?? text.number.missing}</span>
                  <SpincrystalMapButton label={info.label} markers={markers} />
                </span>
              </td>
              <td className={cn("px-3 py-1.5 text-right", STATUS_TONES[status])}>
                {t.status[status]}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && (
        <EmptyLine
          action={<ClearFilters onPress={useRealmListStore.getState().resetCrystals} />}
          className="border-border border-t px-3"
        >
          {t.noMatch}
        </EmptyLine>
      )}
    </Panel>
  )
}
