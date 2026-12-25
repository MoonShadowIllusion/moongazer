// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import {
  summarizeUgc,
  UGC_PITY,
  UGC_PITY4,
  UGC_POOLS,
  type UgcPoolKey,
  type UgcRecord,
  type UgcSummary,
  ugcItem,
  ugcPoolOf,
} from "@/domain/ugcWishes"
import {
  bannerOf,
  HARD_PITY,
  type PoolKey,
  type PoolSummary,
  type Pull,
  pullsByPool,
  type RadianceEdit,
  type RadianceLock,
  radianceEdit,
  radianceLock,
  summarizeAll,
  type Tag,
  type WishRecord,
} from "@/domain/wishes"
import { text } from "@/i18n"
import { presentRadiance, type Radiance } from "./archivePresentation"
import { itemView } from "./items"

const t = text.wishes

export type CardKey = PoolKey | `ugc-${UgcPoolKey}`

export type Chip = { label: string; tip: string; tone: "accent" | "plain" }

/** One wish as the card shows it. */
export type CardPull = {
  id: string
  rank: number
  time: number
  name: string
  icon?: string
  /** For a pull of the card's two ranks listed: the wishes since the previous one of its rank. */
  pity: number
  tag?: Tag
  /** The version of the banner it came on; Genshin Impact's only. */
  version?: string
  radiance?: WishRecord["radiance"]
  /** What the user may change about its Capturing Radiance. */
  edit?: RadianceEdit
  /** Why its Capturing Radiance cannot be changed, for its tip. */
  lock?: RadianceLock
}

/** What one pool's card shows: the pity, its state, the numbers and the pulls. */
export type PoolCardModel = {
  key: CardKey
  group: "genshin" | "ugc"
  name: string
  /** The top rank, and the wishes it comes within. */
  top: 4 | 5
  of: number
  novice: boolean
  /** Event banners tag their five-stars and count the featured ones. */
  event: boolean
  total: number
  pity: number
  /** The rank below the top: the wishes since the last of it or better, and the wishes it comes within when known. */
  second: { rank: number; pity: number; of?: number }
  chips: Chip[]
  /** The character banner's only. */
  radiance?: Radiance
  first?: number
  last?: number
  average?: number
  averageUp?: number
  /** Of each rank shown, best first. */
  counts: { rank: number; count: number }[]
  /** Every wish, oldest first. */
  pulls: CardPull[]
  /** The top rank and the one below, newest first; the second empty when the pool doesn't list it. */
  tops: CardPull[]
  seconds: CardPull[]
}

/**
 * The state tags beside a pool's total: the guarantee only while it holds;
 * the character banner's Radiance is a badge after them.
 */
export function chips(pool: PoolSummary): Chip[] {
  const list: Chip[] = []
  const weapon = pool.key === "weapon"
  if ((pool.key === "character" || weapon) && pool.guaranteed) {
    list.push({
      label: t.row.guaranteed,
      tip: weapon ? t.row.guaranteedWeaponTip : t.row.guaranteedTip,
      tone: "accent",
    })
  }
  if (pool.key === "chronicled" && pool.total > 0 && pool.fives.length === 0) {
    list.push({ label: t.row.noFive, tip: t.row.noFive, tone: "plain" })
  }
  if (pool.key === "novice" && pool.pity >= HARD_PITY.novice) {
    list.push({ label: t.row.noviceDone, tip: t.row.noviceDone, tone: "plain" })
  }
  return list
}

function genshinPull(pull: Pull): CardPull {
  const { name, icon } = itemView(pull.itemId, pull.name)
  return {
    id: pull.id,
    rank: pull.rank,
    time: pull.time,
    name,
    icon,
    pity: pull.pity,
    tag: pull.tag,
    version: pull.rank >= 4 ? bannerOf(pull)?.version : undefined,
    radiance: pull.radiance,
    edit: radianceEdit(pull),
    lock: radianceLock(pull),
  }
}

function ugcPull(record: UgcRecord, pity = 0): CardPull {
  const item = ugcItem(record.itemId)
  return {
    id: record.id,
    rank: record.rank,
    time: record.time,
    name: item?.name || record.name || String(record.itemId),
    icon: item?.icon,
    pity,
  }
}

/** A Genshin Impact pool's card, from its summary and all its pulls, oldest first. */
export function poolCard(pool: PoolSummary, pulls: readonly Pull[]): PoolCardModel {
  return {
    key: pool.key,
    group: "genshin",
    name: t.pools[pool.key],
    top: 5,
    of: HARD_PITY[pool.key],
    novice: pool.key === "novice",
    event: pool.key === "character" || pool.key === "weapon",
    total: pool.total,
    pity: pool.pity,
    second: { rank: 4, pity: pool.pity4, of: 10 },
    chips: chips(pool),
    radiance: pool.key === "character" ? presentRadiance(pool) : undefined,
    first: pool.first,
    last: pool.last,
    average: pool.average,
    averageUp: pool.averageUp,
    counts: [
      { rank: 5, count: pool.fives.length },
      { rank: 4, count: pool.fours.length },
      { rank: 3, count: pool.total - pool.fives.length - pool.fours.length },
    ],
    pulls: pulls.map(genshinPull),
    tops: pool.fives.map(genshinPull),
    seconds: pool.fours.map(genshinPull),
  }
}

/** A Miliastra Wonderland ode's card, from its summary and its records, oldest first. */
export function ugcCard(pool: UgcSummary, records: readonly UgcRecord[]): PoolCardModel {
  const top = pool.top === 4 ? 4 : 5
  return {
    key: `ugc-${pool.key}`,
    group: "ugc",
    name: t.ugcPools[pool.key],
    top,
    of: UGC_PITY,
    novice: false,
    event: false,
    total: pool.total,
    pity: pool.pity,
    second: { rank: top - 1, pity: pool.pity2, of: top === 5 ? UGC_PITY4 : undefined },
    chips: [],
    first: pool.first,
    last: pool.last,
    average:
      pool.tops.length > 0
        ? pool.tops.reduce((sum, pull) => sum + pull.pity, 0) / pool.tops.length
        : undefined,
    counts: [5, 4, 3, 2]
      .filter(rank => rank <= top)
      .map(rank => ({ rank, count: pool.counts[rank] ?? 0 })),
    pulls: records.map(record => ugcPull(record)),
    tops: pool.tops.map(pull => ugcPull(pull, pull.pity)),
    seconds: pool.seconds.map(pull => ugcPull(pull, pull.pity)),
  }
}

/** The odes' cards, from their records, oldest first; none for an account without any. */
export function ugcCards(records: readonly UgcRecord[], hideEmpty: boolean): PoolCardModel[] {
  if (records.length === 0) return []
  return summarizeUgc(records)
    .filter(pool => !hideEmpty || pool.total > 0)
    .map(pool =>
      ugcCard(
        pool,
        records.filter(record => ugcPoolOf(record.op) === pool.key),
      ),
    )
}

/** The cards of every pool with records, hidden ones too, in the page's order. */
export function recordedCards(
  records: readonly WishRecord[],
  ugc: readonly UgcRecord[],
): PoolCardModel[] {
  const pulls = pullsByPool(records)
  const genshin = summarizeAll(records)
    .filter(pool => pool.total > 0)
    .map(pool => poolCard(pool, pulls[pool.key]))
  return [...genshin, ...ugcCards(ugc, true)]
}

/** The names of the pools without records; the odes count only for an account with records of either. */
export function emptyPoolNames(pools: readonly PoolSummary[], ugc: readonly UgcRecord[]): string[] {
  const odes =
    ugc.length === 0
      ? []
      : UGC_POOLS.filter(key => !ugc.some(record => ugcPoolOf(record.op) === key))
  return [
    ...pools.filter(pool => pool.total === 0).map(pool => t.pools[pool.key]),
    ...odes.map(key => t.ugcPools[key]),
  ]
}
