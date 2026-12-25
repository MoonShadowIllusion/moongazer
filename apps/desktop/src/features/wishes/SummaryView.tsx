// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Fragment, useMemo, useState } from "react"
import { EmptyState } from "@/components/EmptyState"
import { GameIcon } from "@/components/GameIcon"
import { iconTone } from "@/components/RarityChip"
import { Segmented } from "@/components/Segmented"
import { useTip } from "@/components/Tip"
import {
  bannerOf,
  compareIds,
  type Pull,
  pullsByPool,
  type WishRecord,
  wishInventory,
} from "@/domain/wishes"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatDate, formatNumber, formatTimeWithSeconds } from "@/lib/format"
import { itemView } from "./items"
import { SummaryPulls } from "./SummaryPulls"

const t = text.wishes.summary
type Kind = "characters" | "weapons"
type Entry = ReturnType<typeof wishInventory>[number]
const SHOWN = 12

/**
 * Every character and weapon the records hold and how many times each came,
 * by rarity, most first. Modified from PR #15's ArchiveInventory (Masterain98).
 */
export function SummaryView({ records }: { records: readonly WishRecord[] }) {
  const [kind, setKind] = useState<Kind>("characters")
  const [open, setOpen] = useState<number | null>(null)
  const byItem = useMemo(() => {
    const map = new Map<number, Pull[]>()
    for (const pulls of Object.values(pullsByPool(records))) {
      for (const pull of pulls) {
        const list = map.get(pull.itemId)
        if (list) list.push(pull)
        else map.set(pull.itemId, [pull])
      }
    }
    for (const list of map.values()) list.sort((a, b) => b.time - a.time || compareIds(b.id, a.id))
    return map
  }, [records])
  const lists = useMemo(
    () => ({
      characters: wishInventory(records, "characters"),
      weapons: wishInventory(records, "weapons"),
    }),
    [records],
  )
  const groups = useMemo(() => {
    const byRank = new Map<number, Entry[]>()
    for (const entry of lists[kind]) {
      const list = byRank.get(entry.record.rank)
      if (list) list.push(entry)
      else byRank.set(entry.record.rank, [entry])
    }
    return [...byRank]
  }, [lists, kind])
  return (
    <div className="flex flex-col gap-4">
      <Segmented
        label={t.kindLabel}
        value={kind}
        options={(["characters", "weapons"] as const).map(value => ({
          value,
          label: t.kinds[value](lists[value].length),
        }))}
        onPick={setKind}
        className="self-start"
      />
      {groups.length ? (
        groups.map(([rank, entries]) => (
          <section key={rank} className="flex flex-col gap-2">
            <h2 className="flex items-baseline gap-2 font-semibold text-[16px]">
              {rank ? text.wishes.full.star(rank) : text.wishes.archive.unknown}
              <span className="font-normal text-[12px] text-muted tabular">
                {t.group(
                  kind,
                  entries.length,
                  entries.reduce((sum, entry) => sum + entry.count, 0),
                )}
              </span>
            </h2>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-x-2 gap-y-3">
              {entries.map(entry => (
                <Item
                  key={entry.record.itemId}
                  entry={entry}
                  pulls={byItem.get(entry.record.itemId) ?? []}
                  onOpen={() => setOpen(entry.record.itemId)}
                />
              ))}
            </ul>
          </section>
        ))
      ) : (
        <EmptyState>{t.empty}</EmptyState>
      )}
      <SummaryPulls
        pulls={open === null ? null : (byItem.get(open) ?? null)}
        onClose={() => setOpen(null)}
      />
    </div>
  )
}

type ItemProps = { entry: Entry; pulls: readonly Pull[]; onOpen: () => void }

function Item({ entry: { record, count }, pulls, onOpen }: ItemProps) {
  const { name, icon } = itemView(record.itemId, record.name)
  const tip = useTip<HTMLButtonElement>(<PullsTip name={name} pulls={pulls} />)
  return (
    <li className="min-w-0">
      <button
        type="button"
        {...tip.props}
        onClick={onOpen}
        className="flex w-full min-w-0 cursor-pointer flex-col items-center gap-1 rounded-[12px] focus-visible:outline-2 focus-visible:outline-(--focus) focus-visible:outline-offset-2"
      >
        <span className="relative w-full">
          <GameIcon
            icon={icon}
            label={name}
            className={cn("aspect-square w-full rounded-[12px] text-[13px]", iconTone(record.rank))}
          />
          {/* The count on the icon's corner, as the game marks a stack. */}
          <b className="absolute right-0 bottom-0 min-w-6 rounded-tl-[8px] rounded-br-[10px] bg-[rgb(0_0_0/0.62)] px-1.5 text-center font-semibold text-[13px] text-white leading-5 tabular">
            {formatNumber(count)}
          </b>
        </span>
        <span className="w-full truncate text-center text-[11px] text-muted">{name}</span>
      </button>
      {tip.bubble}
    </li>
  )
}

/** Each pull of the item, newest first: when, on which banner, and at which pity; a long list is cut short. */
function PullsTip({ name, pulls }: { name: string; pulls: readonly Pull[] }) {
  return (
    <span className="flex flex-col gap-0.5">
      <span className="font-normal">{name}</span>
      {/* Columns line up across the rows: time, banner, pity. */}
      <span className="grid grid-cols-[auto_auto_auto] items-center gap-x-2 gap-y-0.5 text-[12px] tabular">
        {pulls.slice(0, SHOWN).map(pull => (
          <Fragment key={pull.id}>
            <span className="text-muted">
              {formatDate(pull.time)} {formatTimeWithSeconds(pull.time)}
            </span>
            <span>{bannerOf(pull)?.name || text.wishes.pools[pull.pool]}</span>
            <span className="text-right">{pull.rank >= 4 && t.pity(pull.pity)}</span>
          </Fragment>
        ))}
      </span>
      {pulls.length > SHOWN && (
        <span className="text-[12px] text-muted">{t.more(pulls.length - SHOWN)}</span>
      )}
    </span>
  )
}
