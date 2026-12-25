// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** Gearing one character alone. As gearTeamSearch.ts, only the gear worker imports it. */

import { wielderKey } from "./builds"
import {
  ANY,
  BY_WEIGHTS,
  buildNeed,
  buildsOf,
  CURRENT,
  type GearData,
  type GearNeed,
  goalOf,
  NO_NEED,
  wearsSets,
  wornNeed,
} from "./gear"
import { better, type Judge, judgeOf, type Reading, readPieces } from "./gearJudge"
import { heldPins } from "./gearPins"
import { goalBuild } from "./gearSearch"
import type { Candidate, SoloGear, SoloMark, SoloOptions, SoloSlot } from "./gearSolo"
import {
  bearerOf,
  changeBy,
  type Each,
  gearable,
  groupOf,
  improves,
  type MemberGear,
  pickedOf,
  type Source,
  scoredPieces,
  suggestedFive,
  withPiece,
} from "./gearTeam"
import { gearOne } from "./gearTeamSearch"
import { type Artifact, SLOTS, type SlotKey } from "./good"

/** The candidates shown for a slot: those that fit the build, and those that do not. */
const FITTING = 5
const OTHERS = 2
/** How much more one that does not fit has to do to be told of. */
const NOTABLE = 1.001
/** How much more pieces others wear have to do to be told of, in percent. */
const WORTH_LENDING = 0.5

/**
 * One character with its best pieces of those no one wears and its own, and with `lend` of those
 * others wear that are not kept as they are; none pinned to another, those pinned to it wherever they
 * are.
 */
export function alone(
  account: Source,
  gear: GearData,
  held: ReturnType<typeof heldPins>,
  each: Each,
  { lend, expected }: SoloOptions,
) {
  const { character, wielder, worn } = each
  const kept = new Set(gear.kept.map(wielderKey))
  const pins = kept.has(wielder) ? [] : (held.get(wielder) ?? [])
  const pinned = new Set([...held.values()].flat())
  const others = account.artifacts.filter(artifact => {
    const { location } = artifact
    if (location === wielder) return false
    if (pinned.has(artifact)) return pins.includes(artifact)
    return location === "" || (lend && !kept.has(location))
  })
  const pool = [...worn, ...others]
  const by = pickedOf(gear, character.key)
  return { pool, member: gearOne(account, gear, each, { pool, pins }, by, { expected }) }
}

/** What the pieces of a character geared alone are compared by, and what they are to make up. */
export function basisOf(
  account: Source,
  gear: GearData,
  each: Each,
  { by }: MemberGear,
  expected: boolean,
) {
  const { character, worn } = each
  const build = goalBuild(buildsOf(gear, character.key), pickedOf(gear, character.key), by)
  const judge = judgeOf(bearerOf(account, each, expected), goalOf(character, build))
  const need = by === CURRENT ? wornNeed(worn) : by === ANY || !build ? NO_NEED : buildNeed(build)
  return judge && { judge, need }
}

/**
 * A character with its best pieces, whatever the others pick, and what else could go in each slot.
 * The pieces `tries` stand in for those suggested, for the readings and the other slots.
 */
export function soloGear(
  account: Source,
  gear: GearData,
  characterKey: string,
  options: SoloOptions,
  tries: readonly Artifact[] = [],
): SoloGear | undefined {
  const each = gearable(account, gear).find(({ character }) => character.key === characterKey)
  if (!each) return undefined
  const held = heldPins(gear, account)
  const { pool, member } = alone(account, gear, held, each, options)
  if (!member) return undefined
  const { character, weapon, weights, worn } = each
  const basis = basisOf(account, gear, each, member, options.expected)
  if (!basis) return undefined
  const { judge, need } = basis
  const read = (pieces: readonly Artifact[]) => readPieces(judge, pieces)
  const stays = groupOf(member) === "stay"
  const suggested = suggestedFive(member)
  const five = tries.reduce(withPiece, suggested)
  const search = { judge, pool, need, read, worn, suggested, five }
  return {
    member,
    ...(tries.length > 0 && {
      tried: {
        picks: scoredPieces(character, weapon, five, weights, options.expected),
        next: read(five),
      },
    }),
    // Nothing to set beside a goblet whose worth the number cannot tell.
    slots: SLOTS.filter(slot => slot !== "goblet" || !member.unrated).map(slot =>
      slotOf(slot, search),
    ),
    ...(stays && !options.lend && { lent: lentTo(account, gear, held, each, options) }),
  }
}

type Search = {
  judge: Judge
  pool: readonly Artifact[]
  need: GearNeed
  read: (pieces: readonly Artifact[]) => Reading
  worn: readonly Artifact[]
  suggested: readonly Artifact[]
  /** The five as they are now, with those tried. */
  five: readonly Artifact[]
}

function slotOf(slot: SlotKey, search: Search): SoloSlot {
  const { judge, pool, need, read, worn, suggested, five } = search
  const at = (pieces: readonly Artifact[]) => pieces.find(({ slotKey }) => slotKey === slot)
  const own = at(worn)
  const best = at(suggested)
  const all = pool.filter(({ slotKey }) => slotKey === slot)
  const mains = need.mains[slot] ?? []
  // A slot with no piece of the main stats asked for takes any, as the search has it.
  const asked = all.some(({ mainStatKey }) => mains.includes(mainStatKey))
  const base = best ? withPiece(five, best) : five.filter(({ slotKey }) => slotKey !== slot)
  const makesSets = wearsSets(base, need)
  const from = readPieces(judge, base)
  const rated = all
    .map((artifact): Candidate => {
      const pieces = withPiece(base, artifact)
      const reading = readPieces(judge, pieces)
      const offSet = makesSets && !wearsSets(pieces, need)
      const offMain = asked && !mains.includes(artifact.mainStatKey)
      const inside = reading.outside <= from.outside + 1e-6
      return { artifact, reading, offSet, offMain, fits: !offSet && !offMain && inside }
    })
    .sort((a, b) => (better(a.reading, b.reading) ? -1 : better(b.reading, a.reading) ? 1 : 0))
  const fitting = rated.filter(({ fits }) => fits).slice(0, FITTING)
  const more = rated
    .filter(({ fits, reading }) => !fits && reading.value > from.value * NOTABLE)
    .sort((a, b) => b.reading.value - a.reading.value)
    .slice(0, OTHERS)
  const listed = rated.filter(
    each =>
      fitting.includes(each) ||
      more.includes(each) ||
      each.artifact === best ||
      each.artifact === own,
  )
  const candidates = [...listed.filter(({ fits }) => fits), ...listed.filter(({ fits }) => !fits)]
  const back = own && at(five) !== own && read(withPiece(five, own))
  return {
    slot,
    ...(back && { back }),
    candidates: candidates.map(each => ({
      ...each,
      reading: read(withPiece(base, each.artifact)),
    })),
  }
}

/** How much more the character does with pieces others wear, when that is a change to make. */
function lentTo(
  account: Source,
  gear: GearData,
  held: ReturnType<typeof heldPins>,
  each: Each,
  options: SoloOptions,
) {
  const { member } = alone(account, gear, held, each, { ...options, lend: true })
  if (!member?.next || groupOf(member) !== "change") return undefined
  const by = changeBy(member.now, member.next)
  const least = member.next.kind === BY_WEIGHTS ? 0 : WORTH_LENDING
  return by !== undefined && by >= least ? by : undefined
}

const markOf = (member: MemberGear): SoloMark => {
  const { now, next = now } = member
  const { value, short, kind, entry } = next
  return {
    group: groupOf(member),
    by: changeBy(now, next),
    next: { value, short, kind, entry },
    improves: improves(member),
  }
}

/** What the list says of each of these characters, geared alone; those without a score left out. */
export function soloMarks(
  account: Source,
  gear: GearData,
  characterKeys: readonly string[],
  options: SoloOptions,
): Record<string, SoloMark> {
  const held = heldPins(gear, account)
  const marks = gearable(account, gear)
    .filter(({ character }) => characterKeys.includes(character.key))
    .flatMap(each => {
      const { member } = alone(account, gear, held, each, options)
      return member ? [[each.character.key, markOf(member)] as const] : []
    })
  return Object.fromEntries(marks)
}
