// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useState } from "react"
import { Bar } from "@/components/Bar"
import { Switch } from "@/components/Switch"
import type { Account } from "@/domain/account"
import { markRules, WEIGHTED, weightKey } from "@/domain/artifactMark"
import type { Stat, Weights } from "@/domain/artifactMarkCharacters"
import { wielderKey } from "@/domain/builds"
import { type GearData, weightsOf } from "@/domain/gear"
import type { Character } from "@/domain/good"
import { statName } from "@/domain/names"
import { text } from "@/i18n"
import { useGearStore } from "@/stores/gearStore"

const t = text.gear.builds
const FIELD =
  "mg-field flex h-8 w-16 flex-none items-center rounded-[8px] border bg-(--field-background) px-2"

/** As the character page names a weight: the percentage of HP, ATK and DEF says so. */
function weightName(key: string) {
  return key === "hp_" || key === "atk_" || key === "def_" ? `${statName(key)}%` : statName(key)
}

type Props = { account: Account; gear: GearData; character: Character }

/**
 * The weights a character's artifacts are scored by: miao-plugin's as they are for what it
 * wields and wears, or the player's own, one number a stat.
 */
export function WeightsEditor({ account, gear, character }: Props) {
  const { key } = character
  const own = weightsOf(gear, key)
  const wielder = wielderKey(key)
  const usual = markRules(
    character,
    account.weapons.find(weapon => weapon.location === wielder),
    account.artifacts.filter(artifact => artifact.location === wielder),
  ).weights
  const { change } = useGearStore.getState()
  const save = (weights: Weights | undefined) =>
    change(data => {
      const { [key]: _, ...rest } = data.weights
      return { ...data, weights: weights ? { ...rest, [key]: weights } : rest }
    })
  const shown = own ?? usual
  return (
    <>
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="font-semibold text-[13px]">{t.weights}</span>
          <span className="text-[12px] text-muted">{t.weightsLine}</span>
        </div>
        <span className="flex flex-none items-center gap-2 text-[13px]">
          {t.customWeights}
          <Switch
            checked={own !== undefined}
            label={t.customWeights}
            onChange={on => save(on ? { ...usual } : undefined)}
          />
        </span>
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-x-8 gap-y-2">
        {WEIGHTED.flatMap(stat => {
          const named = weightKey(stat, key)
          if (!named) return []
          const name = weightName(named)
          const weight = shown[stat] ?? 0
          return [
            <li key={stat} className="flex items-center gap-3 text-[13px]">
              <span className="w-36 flex-none truncate">{name}</span>
              <Bar
                value={weight / 100}
                tone={own ? "accent" : "muted"}
                className="min-w-0 flex-1"
              />
              {own ? (
                <WeightField
                  value={weight}
                  label={t.weightOf(name)}
                  onCommit={next => save(withWeight(own, stat, next))}
                />
              ) : (
                <span className="tabular w-16 flex-none text-right">{weight}</span>
              )}
            </li>,
          ]
        })}
      </ul>
    </>
  )
}

/** The weights with one changed; a stat at zero is left out, as miao-plugin's own. */
function withWeight(weights: Weights, stat: Stat, value: number): Weights {
  const { [stat]: _, ...rest } = weights
  return value > 0 ? { ...rest, [stat]: value } : rest
}

type FieldProps = { value: number; label: string; onCommit: (value: number) => void }

function WeightField({ value, label, onCommit }: FieldProps) {
  const [typed, setTyped] = useState(String(value))
  const [shown, setShown] = useState(value)
  if (shown !== value) {
    setShown(value)
    setTyped(String(value))
  }
  return (
    <label className={FIELD}>
      <span className="sr-only">{label}</span>
      <input
        type="number"
        min={0}
        max={100}
        step={5}
        value={typed}
        onChange={e => {
          const next = e.currentTarget.value
          const n = Number(next)
          setTyped(next)
          if (next !== "" && Number.isInteger(n) && n >= 0) onCommit(Math.min(n, 100))
        }}
        onBlur={() => setTyped(String(value))}
        className="tabular w-full min-w-0 bg-transparent text-right text-foreground outline-none"
      />
    </label>
  )
}
