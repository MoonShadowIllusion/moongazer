// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * About how much resin what the plan is still short of takes, and how many
 * days that is. Only what resin buys counts: talent books, weapon ascension
 * materials, world and weekly bosses' drops, character EXP and Mora. Runs keep
 * their fractions till a source's are added up; a weekly boss's are whole, as
 * each is claimed once a week.
 */

import type { Account } from "@/domain/account"
import { familyOptions } from "@/domain/customCharacter"
import { weaponFamilyOptions } from "@/domain/customWeapon"
import { currentBosses, projectResin, WEEKLY_DISCOUNTS } from "@/domain/daily"
import { planner as data } from "@/domain/gameData"
import { lastWeeklyReset, serverZone, type Zone } from "@/domain/gameTime"
import {
  MORA_EXP_GROUP,
  type Plan,
  type ResinOption,
  summaryGroup,
  WEEKLY_BOSS_GROUP,
  WORLD_BOSS_GROUP,
} from "@/domain/plan"
import { CHARACTER_EXP, type Line, tierOf } from "@/domain/planner"

const DAY = 86_400_000
/** One each 8 minutes. */
const RESIN_A_DAY = 180
/** What a Condensed, Fragile or Transient Resin is worth. */
const RESIN_AN_ITEM = 60
/** Every source gives this much Mora a resin on top; a weekly boss for its full price, always. */
const MORA_A_RESIN = 50
const WEEKLY_PRICE = { half: 30, full: 60 }

/** Where resin goes, in the order the planner lists it, with a claim's price. */
const PRICES = { book: 20, weapon: 20, worldBoss: 40, weeklyBoss: 60, exp: 20, mora: 20 }
export type ResinSource = keyof typeof PRICES
const SOURCES = Object.keys(PRICES) as ResinSource[]

/**
 * What a claim gives on average: domain materials in pieces of the lowest
 * tier, a weekly boss's three materials together, and the Mora that comes with
 * each. By World Level from 5, which stands for those below.
 */
type Drops = Record<ResinSource, number> & {
  extraMora: Record<"book" | "weapon" | "worldBoss" | "weeklyBoss", number>
}
const DROPS: Record<5 | 6 | 7 | 8 | 9, Drops> = {
  5: {
    ...{ mora: 52000, exp: 102500, book: 7.8, weapon: 16.708, worldBoss: 2.2, weeklyBoss: 1 },
    extraMora: { book: 2050, weapon: 2200, worldBoss: 4450, weeklyBoss: 7600 },
  },
  6: {
    ...{ mora: 60000, exp: 122500, book: 10.12, weapon: 16.708, worldBoss: 2.2, weeklyBoss: 1.55 },
    extraMora: { book: 2375, weapon: 2200, worldBoss: 4725, weeklyBoss: 8000 },
  },
  7: {
    ...{ mora: 60000, exp: 122500, book: 10.12, weapon: 16.708, worldBoss: 2.56, weeklyBoss: 2.1 },
    extraMora: { book: 2375, weapon: 2200, worldBoss: 5200, weeklyBoss: 8100 },
  },
  8: {
    ...{ mora: 60000, exp: 122500, book: 10.12, weapon: 16.708, worldBoss: 2.56, weeklyBoss: 2.4 },
    extraMora: { book: 2375, weapon: 2200, worldBoss: 6000, weeklyBoss: 8100 },
  },
  9: {
    ...{ mora: 60000, exp: 122500, book: 10.12, weapon: 16.708, worldBoss: 3, weeklyBoss: 2.4 },
    extraMora: { book: 2375, weapon: 2200, worldBoss: 6000, weeklyBoss: 8100 },
  },
}

function dropsAt(worldLevel = 9) {
  return DROPS[Math.min(9, Math.max(5, worldLevel)) as keyof typeof DROPS] ?? DROPS[9]
}

/** A weekly boss claim's average drops, of its three materials together. */
export function weeklyDrops(worldLevel?: number) {
  return dropsAt(worldLevel).weeklyBoss
}

const BOOKS = new Set(familyOptions("book").flat())
const WEAPON_MATERIALS = new Set(weaponFamilyOptions("weapon").flat())
const WORLD_BOSS = new Set(familyOptions("boss").flat())
/** Each weekly boss's drops to the boss, told apart by which convert into each other. */
const WEEKLY_BOSS = new Map(
  data.convert.weekly.flatMap((boss, i) => boss.members.map(key => [key, i] as const)),
)

/** The sources each option covers: a Domain gives talent books or weapon materials. */
const COVERS: Record<ResinOption, readonly ResinSource[]> = {
  mora: ["mora"],
  exp: ["exp"],
  worldBoss: ["worldBoss"],
  domain: ["book", "weapon"],
}

const GROUPS: Record<ResinSource, string> = {
  book: summaryGroup([...BOOKS][0] ?? ""),
  weapon: summaryGroup([...WEAPON_MATERIALS][0] ?? ""),
  worldBoss: WORLD_BOSS_GROUP,
  weeklyBoss: WEEKLY_BOSS_GROUP,
  exp: MORA_EXP_GROUP,
  mora: MORA_EXP_GROUP,
}

/** The summary group (summaryGroup's id) a source's materials are listed in. */
export function sourceGroup(source: ResinSource) {
  return GROUPS[source]
}

/** What an estimate goes by besides the materials. */
export type ResinTerms = {
  worldLevel?: number
  /** Whether a weekly boss's drops may stand in for each other. */
  convertWeekly: boolean
  /** The weekly bosses' half-price claims: left this week, and a week's. */
  halfPriced?: { left: number; limit: number }
  /** Left out, as if not farmed at all: the Mora that comes with them does not count either. */
  skips?: readonly ResinOption[]
  /** The account's server, whose weekly reset the weeks count to. */
  zone: Zone
}

export type ResinEstimate = {
  /** The sources anything is short from, in SOURCES' order. */
  rows: { source: ResinSource; runs: number; resin: number }[]
  resin: number
  /** How many weeks the weekly boss needed most is needed in, this one counted. */
  weeks: number
  zone: Zone
}

/** Rounded up, a whole number that floating point put a hair above itself kept. */
const whole = (runs: number) => Math.ceil(runs - 1e-9)

/**
 * The resin for `runs` of each weekly boss, one a week each from this week on:
 * which were claimed this week is not known, so none counts as claimed.
 */
function weeklyResin(runs: readonly number[], half: ResinTerms["halfPriced"]) {
  let resin = 0
  for (let week = 1; week <= Math.max(0, ...runs); week++) {
    const claims = runs.filter(count => count >= week).length
    const limit = half?.limit ?? WEEKLY_DISCOUNTS
    const cheap = Math.min(claims, week === 1 ? (half?.left ?? limit) : limit)
    resin += cheap * WEEKLY_PRICE.half + (claims - cheap) * WEEKLY_PRICE.full
  }
  return resin
}

/** The estimate for what `lines`, one for each material, are short of. */
export function estimateResin(
  lines: Iterable<Pick<Line, "key" | "need" | "have">>,
  { worldLevel, convertWeekly, halfPriced, skips = [], zone }: ResinTerms,
): ResinEstimate {
  const drops = dropsAt(worldLevel)
  const runs = { book: 0, weapon: 0, worldBoss: 0, weeklyBoss: 0, exp: 0, mora: 0 }
  const bosses = new Map<number, number[]>()
  let mora = 0
  for (const { key, need, have } of lines) {
    const short = need - have
    if (short <= 0) continue
    const boss = WEEKLY_BOSS.get(key)
    if (key === "Mora") mora = short
    else if (key === CHARACTER_EXP) runs.exp += short / drops.exp
    else if (BOOKS.has(key)) runs.book += (short * 3 ** tierOf(key)) / drops.book
    else if (WEAPON_MATERIALS.has(key)) runs.weapon += (short * 3 ** tierOf(key)) / drops.weapon
    else if (WORLD_BOSS.has(key)) runs.worldBoss += short / drops.worldBoss
    else if (boss !== undefined) bosses.set(boss, [...(bosses.get(boss) ?? []), short])
  }
  // Without converting, a claim gives a third of its drops of each of the boss's three materials.
  const weekly = [...bosses.values()].map(shorts =>
    whole(
      (convertWeekly ? shorts.reduce((sum, n) => sum + n, 0) : Math.max(...shorts) * 3) /
        drops.weeklyBoss,
    ),
  )
  runs.weeklyBoss = weekly.reduce((sum, n) => sum + n, 0)
  for (const source of skips.flatMap(option => COVERS[option])) runs[source] = 0
  if (skips.includes("mora")) mora = 0
  for (const source of SOURCES) {
    const extra = source in drops.extraMora ? drops.extraMora[source as "book"] : 0
    mora -= runs[source] * (extra + PRICES[source] * MORA_A_RESIN)
  }
  runs.mora = Math.max(0, mora) / (drops.mora + PRICES.mora * MORA_A_RESIN)
  const rows = SOURCES.map(source => {
    const count = whole(runs[source])
    const resin = source === "weeklyBoss" ? weeklyResin(weekly, halfPriced) : count * PRICES[source]
    return { source, runs: count, resin }
  }).filter(row => row.runs > 0)
  return {
    rows,
    resin: rows.reduce((sum, row) => sum + row.resin, 0),
    weeks: Math.max(0, ...weekly),
    zone,
  }
}

/**
 * The days an estimate takes at the rate resin comes back, with `stock` there
 * to begin with, or till the last week a weekly boss is needed in begins if
 * that is later; `weeks` is given when it is.
 */
export function resinDays(
  { resin, weeks, zone }: Pick<ResinEstimate, "resin" | "weeks" | "zone">,
  now: number,
  stock = 0,
) {
  const byResin = Math.max(0, (resin - stock) / RESIN_A_DAY)
  const byWeeks = weeks > 1 ? (lastWeeklyReset(now, zone) - now) / DAY + (weeks - 1) * 7 : 0
  return byWeeks > byResin ? { days: Math.ceil(byWeeks), weeks } : { days: Math.ceil(byResin) }
}

/** How many days' resin `count` resin items are. */
export function itemDays(count: number) {
  return (count * RESIN_AN_ITEM) / RESIN_A_DAY
}

/** What an account's estimates go by at `now`. */
export function resinTerms(
  account: Account,
  plan: Pick<Plan, "convert" | "resinSkips">,
  takenAt: number,
  now: number,
): ResinTerms {
  const bosses = account.tasks?.weeklyBosses
  const zone = serverZone(account.player?.uid)
  return {
    worldLevel: account.player?.wl,
    convertWeekly: plan.convert?.includes("weekly") ?? false,
    halfPriced: bosses && currentBosses(bosses, takenAt, now, zone),
    skips: plan.resinSkips,
    zone,
  }
}

/** The resin an account has to spend now: its Original Resin, and its Condensed Resin's worth. */
export function resinStock(account: Account, now: number) {
  const resin = account.tasks?.resin
  const condensed = account.materials.get("CondensedResin") ?? 0
  return (resin ? projectResin(resin, now).value : 0) + condensed * RESIN_AN_ITEM
}
