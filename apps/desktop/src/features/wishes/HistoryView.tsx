// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useMemo } from "react"
import { HEADER_CELL } from "@/components/ColumnHeader"
import { ClearFilters, EmptyLine } from "@/components/EmptyState"
import { GameIcon } from "@/components/GameIcon"
import { LabeledSelect } from "@/components/LabeledSelect"
import { iconTone } from "@/components/RarityChip"
import { SearchBox } from "@/components/SearchBox"
import { Segmented } from "@/components/Segmented"
import { ShownCount } from "@/components/ShownCount"
import { Tag, tagClass } from "@/components/Tag"
import { Tip } from "@/components/Tip"
import type { Account } from "@/domain/account"
import { featuredHistory, itemOf, latestVersion, VERSIONS } from "@/domain/wishes"
import { lang, text } from "@/i18n"
import { cn } from "@/lib/cn"
import { useDragScroll } from "@/lib/useDragScroll"
import { type HistorySort, useWishViewsStore } from "@/stores/wishViewsStore"
import { itemView } from "./items"

const t = text.wishes.history
const SORTS: readonly HistorySort[] = ["gap", "recent", "count"]
/** Versions since the last time featured from which the gap shows in amber. */
const LONG_GAP = 12

/**
 * The columns that stay as the versions scroll sideways: all three in Chinese; in English only
 * the names with their constellations, which are too wide for the others to stop beside.
 */
const PINNED =
  lang === "en"
    ? { name: "border-r", count: "z-0", gap: "z-0", head: "z-2" }
    : { name: "", count: "left-[164px]", gap: "left-[216px]", head: "" }

/** Newest version first; a line before each major version. */
const ORDER = VERSIONS.map((_, i) => i).toReversed()
const major = (index: number) => VERSIONS[index]?.split(".")[0]

type Row = {
  itemId: number
  name: string
  icon?: string
  /** The account's constellation, for a character it has. */
  owned?: number
  count: number
  last: number
  /** Versions since last featured; -1 for one now in the standard wish. */
  gap: number
  halves: Set<string>
}

/**
 * Every featured character and weapon by version, newest on the left: when it
 * was featured, how often, and how many versions ago it last was.
 */
export function HistoryView({ account }: { account: Account | undefined }) {
  const kind = useWishViewsStore(s => s.historyKind)
  const star = useWishViewsStore(s => s.historyStar)
  const sort = useWishViewsStore(s => s.historySort)
  const query = useWishViewsStore(s => s.historyQuery)
  const {
    setHistoryKind: setKind,
    setHistoryStar: setStar,
    setHistorySort: setSort,
    setHistoryQuery: setQuery,
    resetHistory,
  } = useWishViewsStore.getState()
  const latest = VERSIONS.length - 1
  const { second } = latestVersion()
  const { rows, total } = useMemo(() => {
    const list: Row[] = featuredHistory()
      .filter(item => item.kind === kind && String(item.rank) === star)
      .map(item => {
        const last = Math.max(...item.times.map(time => time.version))
        const key = itemOf(item.itemId)?.key
        const owned =
          kind === "characters"
            ? account?.characters.find(c => c.key === key)?.constellation
            : undefined
        return {
          itemId: item.itemId,
          ...itemView(item.itemId),
          owned,
          count: item.times.length,
          last,
          gap: star === "5" && item.standard ? -1 : latest - last,
          halves: new Set(
            item.times.map(time => `${time.version}-${time.half}${time.chronicled ? "c" : ""}`),
          ),
        }
      })
    const q = query.trim().toLowerCase()
    const found = q === "" ? list : list.filter(row => row.name.toLowerCase().includes(q))
    const byName = (a: Row, b: Row) => a.name.localeCompare(b.name, "zh")
    const compare: Record<HistorySort, (a: Row, b: Row) => number> = {
      gap: (a, b) => b.gap - a.gap || byName(a, b),
      recent: (a, b) => b.last - a.last || byName(a, b),
      count: (a, b) => b.count - a.count || b.last - a.last,
    }
    // Ones now in the standard wish go last, whatever the order.
    found.sort((a, b) => Number(a.gap < 0) - Number(b.gap < 0) || compare[sort](a, b))
    return { rows: found, total: list.length }
  }, [kind, star, sort, query, account, latest])
  const fill = star === "5" ? "bg-(--gold-fg)" : "bg-(--purple-fg)"
  const sticky = "sticky z-1 bg-overlay"
  const { handlers, dragging } = useDragScroll<HTMLDivElement>()
  return (
    // Fills the page's height: the table scrolls on its own, and the legend stays under it.
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto flex flex-wrap gap-2">
          <Segmented
            label={t.kindLabel}
            value={kind}
            options={(["characters", "weapons"] as const).map(k => ({
              value: k,
              label: t.kinds[k],
            }))}
            onPick={setKind}
          />
          <Segmented
            label={t.starLabel}
            value={star}
            options={(["5", "4"] as const).map(s => ({ value: s, label: t.stars[s] }))}
            onPick={setStar}
          />
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <SearchBox value={query} label={t.search} onChange={setQuery} />
          <LabeledSelect
            label={t.sortLabel}
            value={sort}
            options={SORTS.map(s => ({ value: s, label: t.sorts[s] }))}
            onChange={value => setSort(SORTS.find(s => s === value) ?? "gap")}
          />
          <ShownCount shown={rows.length} total={total} format={t.shown} />
        </div>
      </div>
      <section
        aria-label={t.table}
        className="glass flex min-h-[240px] flex-1 flex-col overflow-hidden rounded-[16px] border border-border bg-surface"
      >
        <div
          {...handlers}
          className={cn(
            "min-h-0 flex-1 select-none overflow-auto",
            dragging ? "cursor-grabbing" : "cursor-grab",
          )}
        >
          <table className="border-separate border-spacing-0 text-[13px] tabular">
            <caption className="sr-only">{t.caption(t.stars[star], t.kinds[kind])}</caption>
            <thead>
              <tr>
                <th
                  scope="col"
                  className={cn(
                    HEADER_CELL,
                    sticky,
                    "top-0 left-0 z-3 min-w-[164px] border-(--separator) border-b",
                    PINNED.name,
                  )}
                >
                  {t.kinds[kind]}
                </th>
                <th
                  scope="col"
                  className={cn(
                    HEADER_CELL,
                    sticky,
                    "top-0 z-3 min-w-[52px] border-(--separator) border-b px-1.5 text-right",
                    PINNED.count,
                    PINNED.head,
                  )}
                >
                  {t.count}
                </th>
                <th
                  scope="col"
                  className={cn(
                    HEADER_CELL,
                    sticky,
                    "top-0 z-3 min-w-[72px] border-(--separator) border-r border-b pr-3 pl-1.5 text-right",
                    PINNED.gap,
                    PINNED.head,
                  )}
                >
                  {t.gap}
                </th>
                {ORDER.map((index, k) => (
                  <th
                    key={index}
                    scope="col"
                    className={cn(
                      "sticky top-0 z-2 min-w-[21px] border-(--separator) border-b bg-overlay pt-2 pb-1.5 font-normal text-[10px]",
                      index === latest ? "font-semibold text-(--accent-text)" : "text-muted",
                      k > 0 &&
                        major(ORDER[k - 1] ?? 0) !== major(index) &&
                        "border-l border-l-border",
                    )}
                  >
                    <Tip
                      content={
                        index === latest ? t.currentVersion(VERSIONS[index] ?? "") : VERSIONS[index]
                      }
                      className="mx-auto block rotate-180 leading-none [writing-mode:vertical-rl]"
                    >
                      {VERSIONS[index]}
                    </Tip>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={row.itemId}>
                  <th
                    scope="row"
                    className={cn(
                      sticky,
                      "left-0 border-(--separator) border-b px-3 py-1 text-left font-normal",
                      PINNED.name,
                    )}
                  >
                    <span className="flex items-center gap-2 whitespace-nowrap">
                      <GameIcon
                        icon={row.icon}
                        label={row.name}
                        className={cn("size-7 rounded-[6px] text-[11px]", iconTone(Number(star)))}
                      />
                      <span>{row.name}</span>
                      {row.owned !== undefined && (
                        <Tip content={t.owned} className={tagClass({ tone: "accent" })}>
                          {text.characters.constellationValue(row.owned)}
                        </Tip>
                      )}
                    </span>
                  </th>
                  <td
                    className={cn(
                      sticky,
                      "border-(--separator) border-b px-1.5 py-1 text-right",
                      PINNED.count,
                    )}
                  >
                    {row.count}
                  </td>
                  <td
                    className={cn(
                      sticky,
                      "whitespace-nowrap border-(--separator) border-r border-b py-1 pr-3 pl-1.5 text-right",
                      PINNED.gap,
                      row.gap < 0
                        ? "text-muted"
                        : row.gap === 0
                          ? "text-(--accent-text)"
                          : row.gap >= LONG_GAP && "text-(--warn)",
                    )}
                  >
                    {row.gap < 0 ? t.standard : row.gap === 0 ? t.current : t.versions(row.gap)}
                  </td>
                  {ORDER.map((index, k) => {
                    const a = row.halves.has(`${index}-0`)
                    const b = row.halves.has(`${index}-1`)
                    // Only on the chronicled wish: the same colour, fainter.
                    const ac = !a && row.halves.has(`${index}-0c`)
                    const bc = !b && row.halves.has(`${index}-1c`)
                    const unknown = index === latest && !second
                    return (
                      <td
                        key={index}
                        className={cn(
                          "border-(--separator) border-b px-0.5",
                          index === latest && "bg-(--accent-soft)",
                          k > 0 &&
                            major(ORDER[k - 1] ?? 0) !== major(index) &&
                            "border-l border-l-border",
                        )}
                      >
                        <Tip
                          content={t.cell(VERSIONS[index] ?? "", a, b, unknown, ac, bc)}
                          // Time runs right to left, within a version too: the first half on the right.
                          className="flex flex-row-reverse justify-center gap-px"
                        >
                          <span
                            aria-hidden
                            className={cn(
                              "h-3.5 w-2 rounded-[2px]",
                              a ? fill : ac ? cn(fill, "opacity-40") : "bg-surface-secondary",
                            )}
                          />
                          <span
                            aria-hidden
                            className={cn(
                              "h-3.5 w-2 rounded-[2px]",
                              b
                                ? fill
                                : bc
                                  ? cn(fill, "opacity-40")
                                  : unknown
                                    ? "shadow-[inset_0_0_0_1px_var(--border)]"
                                    : "bg-surface-secondary",
                            )}
                          />
                          <span className="sr-only">
                            {t.cell(VERSIONS[index] ?? "", a, b, unknown, ac, bc)}
                          </span>
                        </Tip>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && (
            <EmptyLine
              action={<ClearFilters onPress={resetHistory} />}
              className="sticky left-0 px-3"
            >
              {t.none}
            </EmptyLine>
          )}
        </div>
      </section>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-muted">
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="flex gap-px">
            <span className="h-3.5 w-2 rounded-[2px] bg-(--separator)" />
            <span className={cn("h-3.5 w-2 rounded-[2px]", fill)} />
          </span>
          {t.legend.first}
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="flex gap-px">
            <span className={cn("h-3.5 w-2 rounded-[2px]", fill)} />
            <span className="h-3.5 w-2 rounded-[2px] bg-(--separator)" />
          </span>
          {t.legend.second}
        </span>
        {star === "5" && (
          <span className="flex items-center gap-1.5">
            <span aria-hidden className={cn("h-3.5 w-2 rounded-[2px] opacity-40", fill)} />
            {t.legend.chronicled}
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="h-3.5 w-2 rounded-[2px] shadow-[inset_0_0_0_1px_var(--border)]"
          />
          {t.legend.unknown}
        </span>
        {kind === "characters" && (
          <span className="flex items-center gap-1.5">
            <Tag tone="accent">{text.characters.constellationValue(2)}</Tag>
            {t.legend.owned}
          </span>
        )}
        <span>{t.legend.note}</span>
      </div>
    </div>
  )
}
