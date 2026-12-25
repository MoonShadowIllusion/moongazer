// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Plus } from "lucide-react"
import { type ReactNode, useState } from "react"
import { FilterChip } from "@/components/FilterChip"
import { LabeledSelect } from "@/components/LabeledSelect"
import { Tip } from "@/components/Tip"
import {
  BY_WEIGHTS,
  type GearBuild,
  isRange,
  LIMIT_STATS,
  type Limit,
  type LimitStat,
  type Limits,
  limitTop,
} from "@/domain/gear"
import type { BuildGoal } from "@/domain/gearTeamSearch"
import { text } from "@/i18n"
import { entryName, isPercent, limitName } from "./names"

const t = text.gear.builds
const FIELD =
  "mg-field flex h-7 w-[92px] flex-none items-center gap-1 rounded-[8px] border bg-(--field-background) px-2 text-[13px]"

type Props = {
  build: GearBuild
  /** What the build goes by now, its defaults filled in. */
  goal: BuildGoal
  /** The entries it can go by, by their titles. */
  entries: readonly string[]
  characterKey: string
  /** The ranges it asks for, the default's included. */
  limits: Limits
  /** The constellation the default's least Energy Recharge is for, if it is for one. */
  floorFrom?: number
  onChange: (build: GearBuild) => void
}

/** What a build's pieces are compared by: the entry, and the range each stat on the panel has to be in. */
export function GoalEditor(props: Props) {
  const { build, goal, entries, characterKey, limits, floorFrom, onChange } = props
  const { entry, autoCap, frozenCap } = goal
  // Those the player added or emptied stay to be filled in.
  const [added, setAdded] = useState<readonly LimitStat[]>([])
  const isShown = (stat: LimitStat) =>
    limits[stat] !== undefined ||
    added.includes(stat) ||
    (stat === "critRate_" && autoCap !== undefined)
  const named = LIMIT_STATS.flatMap(stat => {
    const name = limitName(stat, characterKey)
    return name ? [{ stat, name }] : []
  })
  const rest = named.filter(({ stat }) => !isShown(stat))
  const add = (stat: LimitStat) =>
    setAdded(before => (before.includes(stat) ? before : [...before, stat]))
  const set = (stat: LimitStat, limit: Limit) => {
    if (!isRange(limit)) return
    add(stat)
    const { [stat]: _, ...rest } = build.limits ?? {}
    const empty = limit.min === undefined && limit.max === undefined
    onChange({ ...build, limits: empty ? rest : { ...rest, [stat]: limit } })
  }
  return (
    <>
      <EditRow label={t.entry}>
        <LabeledSelect
          label={t.entry}
          mark={false}
          size="s"
          value={entry}
          options={[...entries, BY_WEIGHTS].map(value => ({ value, label: entryName(value) }))}
          onChange={value => onChange({ ...build, entry: value })}
          className="max-w-full"
        />
      </EditRow>
      <EditRow label={t.limits}>
        <ul className="flex w-full flex-col gap-1.5 empty:hidden">
          {named
            .filter(({ stat }) => isShown(stat))
            .map(({ stat, name }) => {
              const own = build.limits?.[stat] ?? {}
              // Emptied where the default has a least amount, it is none, not the default again.
              const none = stat === "enerRech_" ? null : undefined
              const auto =
                stat !== "critRate_"
                  ? t.noLimit
                  : autoCap === undefined
                    ? t.auto
                    : t.autoCap(Math.round(autoCap))
              return (
                <li key={stat} className="flex flex-wrap items-center gap-1.5 text-[13px]">
                  <Tip whenCut content={name} className="w-28 min-w-0 truncate">
                    {name}
                  </Tip>
                  <AmountField
                    label={t.minOf(name)}
                    stat={stat}
                    value={limits[stat]?.min ?? undefined}
                    placeholder={t.noLimit}
                    onCommit={min => set(stat, { ...own, min: min ?? none })}
                  />
                  <span aria-hidden className="text-muted">
                    –
                  </span>
                  <AmountField
                    label={t.maxOf(name)}
                    stat={stat}
                    value={own.max}
                    placeholder={auto}
                    onCommit={max => set(stat, { ...own, max })}
                  />
                  {stat === "enerRech_" && floorFrom !== undefined && (
                    <span className="text-[12px] text-muted">{t.floorFrom(floorFrom)}</span>
                  )}
                  {stat === "critRate_" && frozenCap && isRange({ ...own, max: frozenCap }) && (
                    <Tip content={t.frozenCapTip} className="flex">
                      <FilterChip
                        size="s"
                        className="px-1.5"
                        pressed={own.max === frozenCap}
                        onPress={() =>
                          set(stat, { ...own, max: own.max === frozenCap ? undefined : frozenCap })
                        }
                      >
                        {t.frozenCap(frozenCap)}
                      </FilterChip>
                    </Tip>
                  )}
                </li>
              )
            })}
        </ul>
        {rest.length > 0 && (
          <LabeledSelect
            label={t.addLimit}
            size="s"
            mark={
              <span className="flex items-center gap-1 text-muted">
                <Plus aria-hidden size={14} />
                {t.addLimit}
              </span>
            }
            value=""
            options={rest.map(({ stat, name }) => ({ value: stat, label: name }))}
            onChange={value => {
              const picked = rest.find(({ stat }) => stat === value)
              if (picked) add(picked.stat)
            }}
          />
        )}
        <span className="text-[12px] text-muted">{t.limitsLine}</span>
        {build.limits?.enerRech_?.min === undefined && limits.enerRech_?.min && (
          <span className="text-[12px] text-muted">{t.erFloorHint}</span>
        )}
      </EditRow>
    </>
  )
}

/** One thing of a build that can be changed, under its name. */
export function EditRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-x-2 border-(--separator) border-t py-1.5 first:border-t-0">
      <span className="pt-1.5 text-[12px] text-muted leading-4">{label}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-1">{children}</div>
    </div>
  )
}

type FieldProps = {
  label: string
  stat: LimitStat
  value: number | undefined
  /** What stands for an empty field. */
  placeholder: string
  onCommit: (value: number | undefined) => void
}

/**
 * An amount of a stat that may be left empty, taken once typed in full: half of one would leave out
 * every combination. One the stat cannot be set to gives way to the one before.
 */
function AmountField({ label, stat, value, placeholder, onCommit }: FieldProps) {
  const [typed, setTyped] = useState(value === undefined ? "" : String(value))
  const [shown, setShown] = useState(value)
  const [edited, setEdited] = useState(false)
  if (shown !== value) {
    setShown(value)
    setTyped(value === undefined ? "" : String(value))
  }
  const commit = (input: HTMLInputElement) => {
    const n = Number(typed)
    // What is no number at all reads as empty, and stays in the field unless it is taken out.
    const bad = input.validity.badInput
    if (bad) input.value = ""
    setTyped(value === undefined ? "" : String(value))
    setEdited(false)
    // One typed anew counts even where it is the default's.
    if (!edited || bad) return
    if (typed === "") onCommit(undefined)
    else if (Number.isInteger(n) && n > 0 && n <= limitTop(stat)) onCommit(n)
  }
  return (
    <label className={FIELD}>
      <span className="sr-only">{label}</span>
      <input
        type="number"
        min={1}
        max={limitTop(stat)}
        value={typed}
        placeholder={placeholder}
        onChange={e => {
          setTyped(e.currentTarget.value)
          setEdited(true)
        }}
        onKeyDown={e => {
          if (e.key === "Enter") e.currentTarget.blur()
        }}
        onBlur={e => commit(e.currentTarget)}
        className="tabular w-full min-w-0 bg-transparent text-foreground outline-none placeholder:text-muted"
      />
      {typed !== "" && isPercent(stat) && <span className="text-muted">%</span>}
    </label>
  )
}
