// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * What a character that picks early took for next to nothing, back to one after it that does a good
 * deal more with it. As gearTeamSearch.ts, only the gear worker imports it.
 */

import {
  ANY,
  BY_WEIGHTS,
  buildNeed,
  buildsOf,
  CURRENT,
  type GearData,
  type GearNeed,
  goalOf,
  type LimitStat,
  NO_NEED,
  ROLL_POINTS,
  wearsSets,
  wornNeed,
} from "./gear"
import { better, judgeOf, type Reading, readPieces, usefulStats } from "./gearJudge"
import { goalBuild } from "./gearSearch"
import {
  bearerOf,
  groupOf,
  type lineUp,
  losesPieces,
  type MemberGear,
  pickedOf,
  type Source,
  scoredPieces,
  type Team,
  type TeamOptions,
  withPiece,
} from "./gearTeam"
import { type Artifact, SLOTS, type SlotKey } from "./good"

type Waiting = ReturnType<typeof lineUp>["members"][number]
type Seat = {
  each: Waiting
  member: MemberGear
  /** The five it is to wear, how it does with them, and the best it did with any. */
  five: readonly Artifact[]
  at: Reading
  best: Reading
  need: GearNeed
  read: (pieces: readonly Artifact[]) => Reading
  useful: (pieces: readonly Artifact[]) => LimitStat[]
}

/** The most the one giving a piece may lose in all: too little to notice. In shares, or in rolls. */
const MOST_LOST = { share: 0.005, rolls: 0.05 }
/** The least the one it goes to has to gain by it. */
const LEAST_GAINED = { share: 0.02, rolls: 0.5 }

/** Whether a reading is above another by at least that much; none is above its equal, at 0 too. */
const above = (more: Reading, less: Reading, by: { share: number; rolls: number }) =>
  more.value > less.value &&
  (more.kind === BY_WEIGHTS
    ? more.value - less.value >= by.rolls * ROLL_POINTS
    : more.value >= less.value * (1 + by.share))

/** Whether a piece came off someone else, who picked without it: it is not to lie unused then. */
const isTaken = ({ location }: Artifact, { wielder }: Waiting) =>
  location !== "" && location !== wielder

const inSlot = (pieces: readonly Artifact[], slot: SlotKey) =>
  pieces.find(({ slotKey }) => slotKey === slot)

/**
 * The team with pieces given back one at a time, slot for slot: the one before gets the other's old
 * piece or a free one for it. Neither may come to break up its sets, leave its main stats or be
 * further from its ranges and Energy Recharge; pinned pieces, and characters kept as they are or
 * left to choose, are not touched.
 */
export function giveBack(
  account: Source,
  gear: GearData,
  options: TeamOptions,
  listed: readonly Waiting[],
  team: Team,
): Team {
  const givenTo = new Map(team.givenTo)
  const seats = seatsOf(account, gear, options, listed, team.members, givenTo)
  const changed = new Set<Seat>()

  /** Whether a character may have a piece that goes to no one, or comes from one it trades with. */
  const mayHave = ({ each }: Seat, { location }: Artifact) =>
    location === "" || location === each.wielder || options.fromOthers
  /** How a character does with a piece in its slot; none where it must not go there. */
  const tryOn = (seat: Seat, piece: Artifact) => {
    const { need, five, at } = seat
    const mains = need.mains[piece.slotKey] ?? []
    const old = inSlot(five, piece.slotKey)
    const fits = (each: Artifact) => mains.length === 0 || mains.includes(each.mainStatKey)
    if (!mayHave(seat, piece) || (!fits(piece) && !(old && !fits(old)))) return undefined
    const next = withPiece(five, piece)
    if (wearsSets(five, need) && !wearsSets(next, need)) return undefined
    const reading = seat.read(next)
    const worse = reading.outside > at.outside + 1e-6 || reading.short > at.short + 1e-6
    return worse ? undefined : { five: next, at: reading }
  }
  const free = SLOTS.map(slot => account.artifacts.filter(({ slotKey }) => slotKey === slot))
  /** The best the one giving a piece can do without it, if that is still good enough. */
  const without = (seat: Seat, slot: SlotKey, to: Seat) => {
    const old = inSlot(to.five, slot)
    const all = (free[SLOTS.indexOf(slot)] ?? []).filter(each => !givenTo.has(each))
    let top: ReturnType<typeof tryOn>
    for (const piece of !old ? all : isTaken(old, to.each) ? [old] : [old, ...all]) {
      const found = tryOn(seat, piece)
      if (found && (!top || better(found.at, top.at))) top = found
    }
    if (!top || above(seat.best, top.at, MOST_LOST)) return undefined
    return groupOf(withFive(seat, top)) === "change" ? top : undefined
  }

  const isOpen = ({ each, member }: Seat, slot: SlotKey) =>
    !each.pins.some(({ slotKey }) => slotKey === slot) && !(slot === "goblet" && member.unrated)
  const backTo = (seat: Seat, before: readonly Seat[]) => {
    const offers = SLOTS.filter(slot => isOpen(seat, slot)).flatMap(slot =>
      before.flatMap(from => {
        const piece = isOpen(from, slot) ? inSlot(from.five, slot) : undefined
        // One already worn is not taken off for it.
        if (!piece || from.each.worn.includes(piece)) return []
        const found = tryOn(seat, piece)
        const isWorth =
          found &&
          above(found.at, seat.at, LEAST_GAINED) &&
          groupOf(withFive(seat, found)) === "change"
        return isWorth ? [{ from, piece, slot, found }] : []
      }),
    )
    offers.sort((a, b) => b.found.at.value - a.found.at.value)
    for (const { from, piece, slot, found } of offers) {
      const left = without(from, slot, seat)
      if (!left) continue
      const old = inSlot(seat.five, slot)
      if (old) givenTo.delete(old)
      const other = inSlot(left.five, slot)
      if (other) givenTo.set(other, from.each.character.key)
      givenTo.set(piece, seat.each.character.key)
      Object.assign(from, left)
      Object.assign(seat, found, { best: found.at })
      changed.add(from).add(seat)
      return true
    }
    return false
  }
  for (const [index, seat] of seats.entries()) {
    const before = seats.slice(0, index)
    while (backTo(seat, before));
  }
  if (changed.size === 0) return team
  const members = new Map(
    [...changed].map(seat => {
      const { character, weapon, weights } = seat.each
      const picks = scoredPieces(character, weapon, seat.five, weights, options.expected)
      const useful = seat.useful(seat.five)
      return [character.key, { ...seat.member, picks, next: seat.at, useful }] as const
    }),
  )
  return {
    ...team,
    members: team.members.map(member => members.get(member.character.key) ?? member),
    givenTo,
  }
}

const withFive = ({ member }: Seat, { five, at }: Pick<Seat, "five" | "at">): MemberGear => ({
  ...member,
  picks: five.map(artifact => ({ artifact, score: 0 })),
  next: at,
})

/** The characters that can give or get a piece, in the order they pick. */
function seatsOf(
  account: Source,
  gear: GearData,
  { expected }: TeamOptions,
  listed: readonly Waiting[],
  members: readonly MemberGear[],
  givenTo: Map<Artifact, string>,
) {
  const byKey = new Map(listed.map(each => [each.character.key, each]))
  return members.flatMap((member): Seat[] => {
    const { character, by, now, next, kept, picks } = member
    const each = byKey.get(character.key)
    if (!each || !next || !picks || kept) return []
    const group = groupOf(member, losesPieces(member, givenTo))
    if (group === "choose") return []
    const builds = buildsOf(gear, character.key)
    const build = goalBuild(builds, pickedOf(gear, character.key), by)
    const goal = goalOf(character, build)
    const judge = judgeOf(bearerOf(account, each, expected), goal)
    if (!judge) return []
    const need =
      by === CURRENT ? wornNeed(each.worn) : by === ANY || !build ? NO_NEED : buildNeed(build)
    const stays = group === "stay"
    const five = (stays ? member.worn : picks).map(({ artifact }) => artifact)
    if (stays) {
      // It has no use for the pieces picked, and no one is to have what it wears.
      for (const { artifact } of picks) {
        if (givenTo.get(artifact) === character.key && !isTaken(artifact, each)) {
          givenTo.delete(artifact)
        }
      }
      for (const artifact of five) givenTo.set(artifact, character.key)
    }
    const at = stays ? now : next
    const read = (pieces: readonly Artifact[]) => readPieces(judge, pieces)
    const useful = (pieces: readonly Artifact[]) => usefulStats(judge, pieces, goal)
    return [{ each, member, five, at, best: at, need, read, useful }]
  })
}
