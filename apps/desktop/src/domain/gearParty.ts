// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * Gearing the characters of one party with the pieces they wear and those no one does. Every order
 * they can pick in is tried, for the one that costs the party the least. As gearTeamSearch.ts, only
 * the gear worker imports it.
 */

import { ANY, CURRENT, type GearData } from "./gear"
import type { Reading } from "./gearJudge"
import type { ShownParty } from "./gearParties"
import { heldPins } from "./gearPins"
import {
  gearable,
  groupOf,
  losesPieces,
  type MemberGear,
  type PackedTeam,
  type Source,
  type Team,
  type TeamOptions,
} from "./gearTeam"
import { teamGear } from "./gearTeamSearch"
import type { Artifact } from "./good"

export type PartyOptions = Pick<TeamOptions, "expected">

/** What picking with the others costs a member against picking alone. */
export type Loss = {
  /** In percent of its number; none where the two are not the same number. */
  by?: number
  /** The Energy Recharge missing that is not alone, in percent and in rolls; 0 for none. */
  recharge: number
  rolls: number
  /** Whether it makes up its build, or stays inside the ranges set, only alone. */
  broken: boolean
}

export type PartyGear = {
  /** Whom it was asked for, also those there is no data to gear by. */
  members: readonly string[]
  /** The members from the first to pick. */
  team: Team
  /** By member. */
  losses: Record<string, Loss>
  /** What the members but the main one lose together, and what they would if it picked first. */
  rest: number
  restBehindMain: number
  /** The sets of four that more than one member is to wear and whose effect counts once. */
  doubled: { set: string; characterKeys: string[] }[]
}
export type PackedParty = Omit<PartyGear, "team"> & { team: PackedTeam }

/** The sets whose four pieces help the party but do not add up with another's of the same. */
const COUNTS_ONCE = new Set([
  "DeepwoodMemories",
  "NoblesseOblige",
  "TenacityOfTheMillelith",
  "Instructor",
  "ScrollOfTheHeroOfCinderCity",
  "CelestialGift",
  "HeartOfTheFurnace",
  "SilkenMoonsSerenade",
  "SongOfDaysPast",
  "OceanHuedClam",
])

/** The most the main member may lose for the others, in percent. */
const MOST_FOR_OTHERS = 3
/** Rolls and percents closer than this are the same. */
const SAME = 1e-6

/** An order tried: what it costs each member, by key. */
export type Tried = { order: readonly string[]; losses: Record<string, Loss> }

/** What a member loses in all, a roll of Energy Recharge counting as a percent. */
const costOf = ({ by = 0, rolls }: Loss) => by + rolls
const lossesOf = ({ losses }: Tried, main: string) =>
  Object.entries(losses).flatMap(([key, loss]) => (key === main ? [] : [loss]))
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)

/** The order that breaks the fewest builds, then costs the others, then the main one, the least. */
function cheapest<T extends Tried>(tried: readonly T[], main: string): T | undefined {
  const costs = tried.map(each => {
    const own = each.losses[main]
    return [
      Object.values(each.losses).filter(({ broken }) => broken).length,
      sum(lossesOf(each, main).map(costOf)),
      own ? costOf(own) : 0,
    ]
  })
  let best = 0
  for (const [at, cost] of costs.entries()) {
    const differs = cost.map((value, i) => value - (costs[best]?.[i] ?? 0))
    if ((differs.find(value => Math.abs(value) > SAME) ?? 0) < 0) best = at
  }
  return tried[best]
}

/**
 * The order to go by, and the best one with the main member first. The others' losses count as long
 * as the main one loses next to nothing by it: no Energy Recharge, nor its build. Of equal ones the
 * first tried.
 */
export function pickedOrder<T extends Tried>(tried: readonly T[], main: string) {
  const mainFirst = cheapest(
    tried.filter(({ order }) => order[0] === main),
    main,
  )
  const allowed = tried.filter(({ losses }) => {
    const { by = 0, rolls = 0, broken = false } = losses[main] ?? {}
    return !broken && rolls <= SAME && by <= MOST_FOR_OTHERS
  })
  return { picked: cheapest(allowed, main) ?? mainFirst, mainFirst }
}

function ordersOf(keys: readonly string[]): string[][] {
  if (keys.length < 2) return [[...keys]]
  return keys.flatMap((key, at) => ordersOf(keys.toSpliced(at, 1)).map(rest => [key, ...rest]))
}

/** What a member is to wear, and how it does with it. */
function outcomeOf(member: MemberGear, { givenTo }: Team) {
  const { kept, now, next, worn, picks } = member
  const stays = kept || groupOf(member, losesPieces(member, givenTo)) === "stay"
  return { reading: stays ? now : (next ?? now), five: stays ? worn : (picks ?? worn) }
}

const makesBuild = ({ short, by }: MemberGear) => !short || (by !== ANY && by !== CURRENT)

function lossOf(alone: { member: MemberGear; reading: Reading }, member: MemberGear, team: Team) {
  const { reading } = outcomeOf(member, team)
  const from = alone.reading
  const isSame = reading.entry === from.entry
  const rolls = Math.max(0, reading.short - from.short)
  const isShort = rolls > SAME
  return {
    ...(isSame && {
      by: from.value > 0 ? Math.max(0, (1 - reading.value / from.value) * 100) : 0,
    }),
    rolls: isShort ? rolls : 0,
    recharge: isShort ? from.stats.enerRech_ - reading.stats.enerRech_ : 0,
    broken:
      !isSame ||
      (makesBuild(alone.member) && !makesBuild(member)) ||
      (!!member.closest && !alone.member.closest),
  }
}

/** The members with their best pieces; none where fewer than two of them can be geared. */
export function partyGear(
  account: Source,
  gear: GearData,
  { members, main }: Pick<ShownParty, "members" | "main">,
  { expected }: PartyOptions,
): PartyGear | undefined {
  const all = gearable(account, gear)
  const own = all.filter(({ character }) => members.includes(character.key))
  const wielders = new Set(own.map(({ wielder }) => wielder))
  const keyOf = new Map(all.map(({ wielder, character }) => [wielder, character.key]))
  const promised = new Map<Artifact, string>()
  for (const [wielder, pieces] of heldPins(gear, account)) {
    const key = keyOf.get(wielder)
    if (key !== undefined) for (const piece of pieces) promised.set(piece, key)
  }
  for (const { character, worn } of own) {
    if (gear.kept.includes(character.key))
      for (const piece of worn) promised.set(piece, character.key)
  }
  const artifacts = account.artifacts.filter(
    piece =>
      piece.location === "" ||
      wielders.has(piece.location) ||
      members.includes(promised.get(piece) ?? ""),
  )
  const wielderOf = new Map(own.map(({ wielder, character }) => [character.key, wielder]))
  const go = (order: readonly string[]) => {
    // Without the others, a pin for a piece one of them keeps would count.
    const theirs = order.map(key => wielderOf.get(key))
    const isLeft = (piece: Artifact) =>
      order.includes(promised.get(piece) ?? "") || theirs.includes(piece.location)
    return teamGear(
      {
        ...account,
        artifacts: artifacts.filter(piece => !promised.has(piece) || isLeft(piece)),
        characters: account.characters.filter(({ key }) => order.includes(key)),
      },
      { ...gear, tiers: order.map(key => [key]) },
      { fromOthers: true, expected },
      promised,
    )
  }

  const alone = new Map(
    own.flatMap(({ character }) => {
      const team = go([character.key])
      const [member] = team.members
      return member ? [[character.key, { member, ...outcomeOf(member, team) }]] : []
    }),
  )
  if (alone.size < 2) return undefined
  // The main one first, so that of equal orders one of those it leads is taken.
  const inTurn = [main, ...members.filter(key => key !== main)].filter(key => alone.has(key))
  const lead = inTurn[0] ?? main
  const tried = ordersOf(inTurn).map(order => {
    const team = go(order)
    const losses = Object.fromEntries(
      team.members.flatMap(member => {
        const before = alone.get(member.character.key)
        return before ? [[member.character.key, lossOf(before, member, team)]] : []
      }),
    )
    return { order, team, losses }
  })
  const { picked, mainFirst } = pickedOrder(tried, lead)
  if (!picked || !mainFirst) return undefined
  const restOf = (each: Tried) => sum(lossesOf(each, lead).map(({ by = 0 }) => by))
  return {
    members,
    team: picked.team,
    losses: picked.losses,
    rest: restOf(picked),
    restBehindMain: restOf(mainFirst),
    doubled: doubledIn(picked.team),
  }
}

function doubledIn(team: Team) {
  const wearing = new Map<string, string[]>()
  for (const member of team.members) {
    const { five } = outcomeOf(member, team)
    const counts = new Map<string, number>()
    for (const { artifact } of five) {
      counts.set(artifact.setKey, (counts.get(artifact.setKey) ?? 0) + 1)
    }
    for (const [set, count] of counts) {
      if (count < 4 || !COUNTS_ONCE.has(set)) continue
      wearing.set(set, [...(wearing.get(set) ?? []), member.character.key])
    }
  }
  return [...wearing].flatMap(([set, characterKeys]) =>
    characterKeys.length > 1 ? [{ set, characterKeys }] : [],
  )
}
