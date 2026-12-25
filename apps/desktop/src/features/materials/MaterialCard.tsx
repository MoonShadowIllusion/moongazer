// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Delta } from "@/components/Delta"
import { GameIcon } from "@/components/GameIcon"
import { CARD_CLICK } from "@/components/Panel"
import { iconTone } from "@/components/RarityChip"
import { Tip } from "@/components/Tip"
import type { Bucket } from "@/domain/trend"
import { cn } from "@/lib/cn"
import { formatNumber, signedDelta } from "@/lib/format"
import type { MaterialRow } from "./order"
import { PinButton } from "./PinButton"
import { Sparkline } from "./Sparkline"

type Props = {
  row: MaterialRow
  /** Opens the item's trend. */
  onOpen: (key: string) => void
  /** Unpins it. */
  onPin: (key: string) => void
  /** The recent days, drawn once read. */
  trend: readonly Bucket[] | undefined
}

/**
 * A pinned material: its icon, name, count and change in a row, and its
 * recent days in a row below. One line of each, so every card is as tall and
 * two rows of them fit their panel. The card opens its trend.
 */
export function MaterialCard({ row, onOpen, onPin, trend }: Props) {
  const { key } = row
  return (
    <li data-glide className="group relative min-w-0">
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => onOpen(key)}
        className={cn(
          "glass flex size-full min-w-0 flex-col gap-2 rounded-[12px] border border-border bg-surface px-3 py-2",
          CARD_CLICK,
        )}
      >
        <CardBody row={row} trend={trend} pinRoom />
      </button>
      <PinButton
        pinned
        onPress={() => onPin(key)}
        className="top-1.5 right-1.5"
        tone="text-foreground"
      />
    </li>
  )
}

type BodyProps = {
  row: MaterialRow
  trend: readonly Bucket[] | undefined
  /** Said where the line goes while there is none, as why. */
  note?: string
  /** Keeps the top right corner free for a pin. */
  pinRoom?: boolean
}

/**
 * What a pinned card shows, also the tip of an item's tile: the icon, name,
 * count and change in a row, and the recent days in a row below.
 */
export function CardBody({ row, trend, note, pinRoom = false }: BodyProps) {
  const { name, icon, rarity, count, change } = row
  return (
    <>
      <span className="flex min-h-11 w-full min-w-0 items-center gap-3">
        {/* Hidden: the name next to it says the same. */}
        <span aria-hidden className="contents">
          <GameIcon
            icon={icon}
            label={name}
            className={cn("size-10 rounded-[8px] text-[16px]", iconTone(rarity))}
          />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          {/* Only the name's line reaches down to the pin. */}
          {pinRoom ? (
            <Tip whenCut content={name} className="mr-6 truncate text-[13px] leading-snug">
              {name}
            </Tip>
          ) : (
            <span className="text-[13px] leading-snug">{name}</span>
          )}
          <span className="tabular flex items-baseline gap-x-2 overflow-hidden whitespace-nowrap">
            <span className="font-semibold text-[16px]">{formatNumber(count)}</span>
            {change !== undefined && change !== 0 && (
              <Delta signed={signedDelta(change)} className="text-[12px]" />
            )}
          </span>
        </span>
      </span>
      {/* Room above and below for the counts of the highest and lowest points. */}
      <span className="block w-full px-1 pt-3 pb-3">
        {trend && trend.length > 1 ? (
          <Sparkline buckets={trend} />
        ) : (
          <span className="flex h-9 items-center justify-center text-[12px] text-muted">
            {note}
          </span>
        )}
      </span>
    </>
  )
}
