// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Segmented } from "@/components/Segmented"
import { Tip } from "@/components/Tip"
import { elementOf } from "@/domain/builds"
import type { LimitStat } from "@/domain/gear"
import type { Reading } from "@/domain/gearJudge"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatNumber } from "@/lib/format"
import { useGearViewStore } from "@/stores/gearViewStore"
import { amountText, entryName, isPercent, limitShort } from "./names"

const t = text.gear.stats
const ORDER: readonly LimitStat[] = [
  "hp",
  "atk",
  "def",
  "eleMas",
  "critRate_",
  "critDMG_",
  "enerRech_",
  "elemental",
  "physical_dmg_",
  "heal_",
]
const MODES = ["panel", "fought"] as const

type Props = {
  characterKey: string
  now: Reading
  /** With the pieces suggested or tried; none when nothing is to change. */
  next?: Reading
  /** The stats that count for the number, listed first. */
  useful: readonly LimitStat[]
  /** The least Energy Recharge by default. */
  erFloor?: number
}

/**
 * A character's stats with the pieces worn and the others: those its number rests on, then the
 * rest without color. As the character screen has them, or as the number is worked out with.
 */
export function StatsCompare({ characterKey, now, next, useful, erFloor }: Props) {
  const wanted = useGearViewStore(s => s.fought)
  const after = next ?? now
  const canFight = now.fought !== undefined && after.fought !== undefined
  const fought = wanted && canFight
  const from = (fought && now.fought) || now.stats
  const to = (fought && after.fought) || after.stats
  const rows = ORDER.filter(stat => {
    if (stat === "elemental") return elementOf(characterKey) !== undefined
    if (stat === "physical_dmg_" || stat === "heal_") return from[stat] > 0 || to[stat] > 0
    return true
  }).map(stat => ({ stat, now: from[stat], next: to[stat] }))
  const idle = rows.filter(({ stat }) => !useful.includes(stat))
  const rates = [now, after].map(({ critRate = 0 }) => critRate)
  const notes = [
    fought && t.foughtBy(entryName(after.title ?? after.entry)),
    erFloor !== undefined && t.floor(amountText("enerRech_", erFloor)),
    Math.max(...rates) > 100 &&
      (fought
        ? t.overflow
        : t.overflowIn([...new Set(rates.map(rate => `${rate.toFixed(0)}%`))].join(" \u2192 "))),
  ].filter(note => note !== false)
  return (
    <section
      aria-label={t.title}
      className="glass-inset flex min-w-0 flex-col rounded-[12px] bg-surface-secondary px-3 py-2 text-[13px]"
    >
      {canFight && (
        <Segmented
          label={t.title}
          value={fought ? "fought" : "panel"}
          options={MODES.map(value => ({
            value,
            label: <Tip content={t.modeTips[value]}>{t.modes[value]}</Tip>,
          }))}
          onPick={mode => useGearViewStore.getState().setFought(mode === "fought")}
          className="mb-1 self-end bg-surface"
        />
      )}
      {rows
        .filter(row => !idle.includes(row))
        .map(row => (
          <Row key={row.stat} {...row} characterKey={characterKey} />
        ))}
      {idle.length > 0 && (
        <div className="mt-1.5 flex flex-col border-(--separator) border-t pt-1.5 text-muted">
          <span className="text-[12px]">{t.idle}</span>
          {idle.map(row => (
            <Row key={row.stat} {...row} characterKey={characterKey} idle />
          ))}
        </div>
      )}
      {notes.length > 0 && (
        <div className="mt-1.5 flex flex-col gap-0.5 border-(--separator) border-t pt-1.5 text-[12px] text-muted">
          {notes.map(note => (
            <span key={note}>{note}</span>
          ))}
        </div>
      )}
    </section>
  )
}

type RowProps = {
  characterKey: string
  stat: LimitStat
  now: number
  next: number
  /** Whether it does nothing for the number: a change is neither good nor bad. */
  idle?: boolean
}

function Row({ characterKey, stat, now, next, idle = false }: RowProps) {
  const percent = isPercent(stat)
  // The difference of what is shown, or the two would not add up.
  const round = (value: number) => (percent ? Math.round(value * 10) / 10 : Math.round(value))
  const by = round(round(next) - round(now))
  const shown = (value: number) => (percent ? round(value).toFixed(1) : formatNumber(round(value)))
  const unit = percent ? "%" : ""
  return (
    <div className="tabular grid grid-cols-[minmax(0,1fr)_auto_52px] items-baseline gap-2 leading-[26px]">
      <span className="truncate">{limitShort(stat, characterKey)}</span>
      <span className="whitespace-nowrap">
        {by !== 0 && `${shown(now)} \u2192 `}
        {shown(next)}
        {unit}
      </span>
      <span
        className={cn(
          "text-right",
          !idle && ["font-semibold", by > 0 ? "text-(--ok)" : "text-(--warn)"],
        )}
      >
        {by !== 0 && `${by > 0 ? "+" : "\u2212"}${shown(Math.abs(by))}`}
      </span>
    </div>
  )
}
