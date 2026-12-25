// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useCallback, useMemo } from "react"
import { FilterChip } from "@/components/FilterChip"
import { GameIcon } from "@/components/GameIcon"
import { GlyphIcon } from "@/components/GlyphIcon"
import { LabeledSelect } from "@/components/LabeledSelect"
import { ShownCount } from "@/components/ShownCount"
import { upgradesLeft } from "@/domain/artifactValue"
import { type Artifact, SLOT_ICONS, SLOTS } from "@/domain/good"
import { lookup, statName } from "@/domain/names"
import { lang, text } from "@/i18n"
import { formatNumber } from "@/lib/format"
import { LEVEL_FILTERS, useGearViewStore } from "@/stores/gearViewStore"
import type { TidyRow } from "./useTidy"
import { mainOptions, setOptions } from "./values"

const t = text.gear.value

/** The filters by slot, set, main stat and level, and which pieces pass them. */
export function useTidyFilters(rows: readonly TidyRow[]) {
  const slot = useGearViewStore(s => s.slot)
  const pickedSet = useGearViewStore(s => s.set)
  const pickedMain = useGearViewStore(s => s.main)
  const levels = useGearViewStore(s => s.levels)
  const all = useMemo(() => rows.map(({ ranked }) => ranked.row), [rows])
  const sets = useMemo(() => setOptions(all), [all])
  // A set or main stat picked in another snapshot or slot may be missing here.
  const set = sets.some(option => option.value === pickedSet) ? pickedSet : null
  const mains = useMemo(() => mainOptions(all, slot), [all, slot])
  const main = pickedMain !== null && mains.includes(pickedMain) ? pickedMain : null
  const passes = useCallback(
    (artifact: Artifact) =>
      (slot === null || artifact.slotKey === slot) &&
      (set === null || artifact.setKey === set) &&
      (main === null || artifact.mainStatKey === main) &&
      (levels === "all" || upgradesLeft(artifact) > 0 === (levels === "unlevelled")),
    [slot, set, main, levels],
  )
  return { slot, set, main, levels, sets, mains, passes }
}

type Props = Omit<ReturnType<typeof useTidyFilters>, "passes"> & {
  shown: number
  total: number
  /** The most pieces a group can have. */
  most: number
}

export function TidyFilters({ slot, set, main, levels, sets, mains, shown, total, most }: Props) {
  const { setSlot, setSet, setMain, setLevels } = useGearViewStore.getState()
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <fieldset aria-label={t.bySlot} className="flex flex-wrap gap-1.5">
        <FilterChip pressed={slot === null} onPress={() => setSlot(null)}>
          {t.all}
        </FilterChip>
        {SLOTS.map(option => (
          <FilterChip key={option} pressed={slot === option} onPress={() => setSlot(option)}>
            <GlyphIcon icon={SLOT_ICONS[option]} className="size-4" />
            {text.game.slotsShort[option]}
          </FilterChip>
        ))}
      </fieldset>
      <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
        <LabeledSelect
          label={t.set}
          value={set ?? ""}
          options={[
            { value: "", label: t.allSets, hint: formatNumber(most) },
            ...sets.map(({ value, label, count }) => ({
              value,
              label,
              hint: formatNumber(count),
              icon: (
                <span aria-hidden className="contents">
                  <GameIcon
                    icon={lookup("artifactSets", value).icon}
                    label={label}
                    className="size-full bg-(--gold-bg) text-(--gold-fg) text-[11px]"
                  />
                </span>
              ),
            })),
          ]}
          onChange={value => setSet(value || null)}
          className={lang === "en" ? "w-45" : "w-50"}
        />
        <LabeledSelect
          label={t.main}
          value={main ?? ""}
          options={[
            { value: "", label: t.allMains },
            ...mains.map(key => ({ value: key, label: statName(key) })),
          ]}
          onChange={value => setMain(value || null)}
        />
        <LabeledSelect
          label={t.levels}
          value={levels}
          options={LEVEL_FILTERS.map(option => ({ value: option, label: t.levelFilters[option] }))}
          onChange={value => {
            const next = LEVEL_FILTERS.find(option => option === value)
            if (next) setLevels(next)
          }}
        />
        <ShownCount shown={shown} total={total} widest={most} format={t.shown} />
      </div>
    </div>
  )
}
