// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import type { Account } from "@/domain/account"
import { expectedScore, upgradesLeft, type Wearer, wearers } from "@/domain/artifactValue"
import { wielderKey } from "@/domain/builds"
import { buildsOf, currentPresets, type GearData, type Presets } from "@/domain/gear"
import type { Artifact, SlotKey } from "@/domain/good"
import { characterData, lookup } from "@/domain/names"
import { lang } from "@/i18n"

/** A character pieces are valued for, as the page shows it. */
export type ValuedWearer = Wearer & {
  name: string
  icon?: string
  /** "Traveler" for any Traveler: what a piece's location says. */
  wielder: string
  /** The sets the character's builds wear. */
  sets: ReadonlySet<string>
}

/** An artifact with what the page shows of it and its value to each character. */
export type ValuedRow = {
  /** The artifact's place in the export: artifacts have no id of their own. */
  id: number
  artifact: Artifact
  setName: string
  /** The upgrades left; 0 at the highest level. */
  upgrades: number
  /** The piece's value to each wearer, in the table's order. */
  scores: readonly number[]
}

export type ValueTable = { wearers: readonly ValuedWearer[]; rows: readonly ValuedRow[] }

type Source = Pick<Account, "characters" | "weapons" | "artifacts">

const byName = new Intl.Collator(lang).compare

/** Every piece's value to every character with a score: highest level first, then by name. */
export function valueTable(account: Source, gear: GearData): ValueTable {
  const list = wearers(account, gear.weights)
    .map(wearer => {
      const { key } = wearer.character
      const { name, icon } = characterData(key)
      return { ...wearer, name, icon, wielder: wielderKey(key), sets: buildSets(gear, key) }
    })
    .sort((a, b) => b.character.level - a.character.level || byName(a.name, b.name))
  return {
    wearers: list,
    rows: account.artifacts.map((artifact, id) => ({
      id,
      artifact,
      setName: lookup("artifactSets", artifact.setKey).name,
      upgrades: upgradesLeft(artifact),
      scores: list.map(({ scorer }) => expectedScore(scorer, artifact)),
    })),
  }
}

const buildSets = (gear: GearData, key: string) =>
  new Set(buildsOf(gear, key).flatMap(build => build.sets))

const tables = new WeakMap<Source, { gear: GearData; presets: Presets; table: ValueTable }>()

/**
 * The table of an account under its builds, made once for both: the page's tabs share it. Only
 * the weights change a score, so a change to the builds keeps the rows.
 */
export function tableOf(account: Source, gear: GearData) {
  const known = tables.get(account)
  const presets = currentPresets()
  if (
    known?.gear.weights === gear.weights &&
    known.gear.builds === gear.builds &&
    known.presets === presets
  ) {
    return known.table
  }
  const table: ValueTable =
    known?.gear.weights === gear.weights
      ? {
          rows: known.table.rows,
          wearers: known.table.wearers.map(wearer => ({
            ...wearer,
            sets: buildSets(gear, wearer.character.key),
          })),
        }
      : valueTable(account, gear)
  tables.set(account, { gear, presets, table })
  return table
}

/** A piece's value to one character. */
export type Fit = { wearer: ValuedWearer; score: number }
export type RankedRow = {
  row: ValuedRow
  /** The highest of its values to the characters counted. */
  value: number
  /** The character it is worth the most to. */
  best: Fit | undefined
}

/** Every row with its value to the characters counted: those picked, or everyone with none picked. */
export function rankRows(table: ValueTable, valuedFor: readonly string[]): RankedRow[] {
  const indexes = countedWearers(table, valuedFor)
  return table.rows.map(row => {
    let best: Fit | undefined
    for (const index of indexes) {
      const wearer = table.wearers[index]
      const score = row.scores[index] ?? 0
      if (wearer && (!best || score > best.score)) best = { wearer, score }
    }
    return { row, value: best?.score ?? 0, best }
  })
}

/** Where in the table the characters counted are: those picked, or everyone with none picked. */
export function countedWearers(table: ValueTable, valuedFor: readonly string[]) {
  const picked = table.wearers.flatMap((wearer, index) =>
    valuedFor.includes(wearer.character.key) ? [index] : [],
  )
  // Picks of another account's characters count no one here: then everyone is counted.
  return picked.length > 0 ? picked : table.wearers.map((_, index) => index)
}

/** A chance as a whole percent; one that is neither none nor certain never reads as such. */
export function chanceText(chance: number) {
  if (chance > 0 && chance < 0.01) return "<1%"
  if (chance < 1 && chance > 0.99) return ">99%"
  return `${Math.round(chance * 100)}%`
}

/** The sets among the rows, by name, with how many pieces of each. */
export function setOptions(rows: readonly ValuedRow[]) {
  const sets = new Map<string, { value: string; label: string; count: number }>()
  for (const { artifact, setName } of rows) {
    const set = sets.get(artifact.setKey)
    if (set) set.count++
    else sets.set(artifact.setKey, { value: artifact.setKey, label: setName, count: 1 })
  }
  return [...sets.values()].sort((a, b) => byName(a.label, b.label))
}

/** The main stats among the rows of a slot (of every slot for null), as stat keys in their first order. */
export function mainOptions(rows: readonly ValuedRow[], slot: SlotKey | null) {
  const keys = new Set<string>()
  for (const { artifact } of rows) {
    if (slot === null || artifact.slotKey === slot) keys.add(artifact.mainStatKey)
  }
  return [...keys]
}
