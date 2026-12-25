// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** The artifact sets by what two pieces of each add, for picking those of a kind together. */

import { lang } from "@/i18n"
import { ELEMENTS } from "./elements"
import { builds as data } from "./gameBuilds"
import { names } from "./gameData"

const bonuses: Record<string, Record<string, number>> = data.setBonuses
const named: Record<string, { name: string }> = names.artifactSets
const byName = new Intl.Collator(lang).compare

/** The sets whose two pieces add the same to one stat; without a stat, those that add to none. */
export type SetGroup = { stat?: string; value?: number; sets: readonly string[] }

const ELEMENTAL_STATS = ELEMENTS.map(element => `${element}_dmg_`)

/** The stats whose groups come first, in this order; the sets without one come last. */
const FIRST = [
  "atk_",
  "eleMas",
  "enerRech_",
  "hp_",
  "def_",
  "heal_",
  "critRate_",
  "physical_dmg_",
  ...ELEMENTAL_STATS,
]

function place({ stat }: SetGroup) {
  if (stat === undefined) return FIRST.length + 1
  const at = FIRST.indexOf(stat)
  return at < 0 ? FIRST.length : at
}

/**
 * Every set the bundled data names, and those of `more` it does not, in groups; each group in the
 * order of its sets' names.
 */
export function setGroups(more: Iterable<string> = []): SetGroup[] {
  const nameOf = (key: string) => (Object.hasOwn(named, key) ? named[key]?.name : undefined) ?? key
  const keys = [...new Set([...Object.keys(named), ...more])].sort((a, b) =>
    byName(nameOf(a), nameOf(b)),
  )
  const groups = new Map<string, { stat?: string; value?: number; sets: string[] }>()
  for (const key of keys) {
    const [[stat, value] = [], other] = Object.entries(
      Object.hasOwn(bonuses, key) ? (bonuses[key] ?? {}) : {},
    )
    const group = other ? {} : { stat, value }
    const id = `${group.stat ?? ""}:${group.value ?? ""}`
    groups.set(id, { ...group, sets: [...(groups.get(id)?.sets ?? []), key] })
  }
  return [...groups.values()].sort((a, b) => place(a) - place(b))
}

/** The groups a short list of kinds shows as one. */
export type SetKind = { id: string; groups: readonly SetGroup[] }
/** The kind of every group of an element's damage. */
export const ELEMENTAL = "elemental"
/** The kind of the groups with one set and of the sets without a stat. */
export const REST = "rest"

/**
 * The groups as kinds, in the groups' order with the rest last. Only a group of several sets is a
 * kind of its own, and the elements' share one: the list of kinds has to stay short.
 */
export function setKinds(groups: readonly SetGroup[]): SetKind[] {
  const kinds = new Map<string, SetGroup[]>()
  for (const group of groups) {
    const { stat, value, sets } = group
    const id =
      stat === undefined
        ? REST
        : ELEMENTAL_STATS.includes(stat)
          ? ELEMENTAL
          : sets.length > 1
            ? `${stat}:${value}`
            : REST
    kinds.set(id, [...(kinds.get(id) ?? []), group])
  }
  const rest = kinds.get(REST)
  kinds.delete(REST)
  if (rest) kinds.set(REST, rest)
  return [...kinds].map(([id, groups]) => ({ id, groups }))
}
