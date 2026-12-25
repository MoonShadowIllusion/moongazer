// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * What gearing every character of an account at once comes to, and what can be told before it is
 * worked out: who takes part, in what order. gearTeamSearch.ts works it out, in the gear worker.
 */

import type { Account } from "./account"
import { pieceScorer } from "./artifactMark"
import type { Weights } from "./artifactMarkCharacters"
import { expectedScore } from "./artifactValue"
import { wielderKey } from "./builds"
import {
  BY_WEIGHTS,
  type GearData,
  type LimitStat,
  type Limits,
  ROLL_POINTS,
  weightsOf,
} from "./gear"
import type { Reading } from "./gearJudge"
import { heldPins } from "./gearPins"
import { pickOrder } from "./gearTiers"
import { type Artifact, type Character, SLOTS, type SlotKey, type Weapon } from "./good"
import type { Gains } from "./stats"

export type TeamOptions = {
  /** Whether a character may take pieces worn by those that pick after it. */
  fromOthers: boolean
  /** Whether a piece below its highest level counts by the average of what levelling gives. */
  expected: boolean
}

/** A piece with its artifact score for the character. */
export type GearPick = { artifact: Artifact; score: number }

/** A character that is geared, before its pieces are picked. */
export type Waiting = {
  character: Character
  /** Whether the character keeps its pieces: nothing is suggested, and no one takes them. */
  kept: boolean
  /** The pieces worn, in slot order, as the character scores them now. */
  worn: GearPick[]
}

/** What picking by CURRENT comes to: the readings before and after, and how many pieces change. */
export type Keeping = { now: Reading; next: Reading; swaps: number }

export type MemberGear = Waiting & {
  /** What the pieces were picked by: a build's id, CURRENT or ANY. */
  by: string
  /**
   * Whether the pieces cannot make up the build, so they were picked by another one, or by ANY, or
   * CURRENT kept.
   */
  short: boolean
  /** The slots with a piece pinned to the character. */
  pins: SlotKey[]
  /** Whether those are what the build, or a range the player set, cannot be met for. */
  blocked?: boolean
  /** The ranges the player set, and the least Energy Recharge by default. */
  limits?: Limits
  erFloor?: number
  /**
   * Whether the character would do worse with the pieces suggested for the sake of a default, not of
   * anything the player chose or a range they set: they are shown, but not put on along with
   * everyone's.
   */
  unadvised: boolean
  /** What keeping the sets worn comes to instead, where that is worth a change and the rest is not. */
  keeping?: Keeping
  /** Whether the goblet stays since the number cannot tell its worth. */
  unrated: boolean
  /** How the character does with what it wears. */
  now: Reading
  /** How it would do with only the pinned pieces changed; none when it wears them all. */
  pinned?: Reading
  /**
   * The pieces suggested, in slot order, as the character would score them wearing these; those
   * worn that are still there where none are inside the ranges the player set.
   */
  picks?: GearPick[]
  /** How it would do with those. */
  next?: Reading
  /** How the pieces closest to the ranges the player set would do, where none are inside them. */
  closest?: Reading
  /** The stats that count for the number of these pieces; every one for BY_WEIGHTS. */
  useful: LimitStat[]
}

export type Team = {
  /** The characters geared, from the first to pick. */
  members: MemberGear[]
  /** The characters with a score that wear nothing and are in no tier. */
  bench: Character[]
  /** The character each piece picked goes to. */
  givenTo: Map<Artifact, string>
}

export type Source = Pick<Account, "characters" | "weapons" | "artifacts"> & {
  /** What quests gave the Traveler. */
  travelerGains?: Gains
}

/** The characters that can be geared, each with what it wears. */
export function gearable(account: Source, gear: Pick<GearData, "weights">) {
  const weaponOf = new Map<string, Weapon>()
  for (const weapon of account.weapons) {
    if (weapon.location && !weaponOf.has(weapon.location)) weaponOf.set(weapon.location, weapon)
  }
  const wornBy = new Map<string, Artifact[]>()
  for (const artifact of account.artifacts) {
    if (!artifact.location) continue
    wornBy.set(artifact.location, [...(wornBy.get(artifact.location) ?? []), artifact])
  }
  const seen = new Set<string>()
  return account.characters.flatMap(character => {
    const wielder = wielderKey(character.key)
    // Every Traveler wears the same pieces: the first one stands for them all.
    if (seen.has(wielder)) return []
    seen.add(wielder)
    const weapon = weaponOf.get(wielder)
    const worn = wornBy.get(wielder) ?? []
    const weights = weightsOf(gear, character.key)
    const scorer = pieceScorer(character, weapon, worn, weights)
    return scorer ? [{ character, wielder, weapon, worn, weights, scorer }] : []
  })
}

export type Each = ReturnType<typeof gearable>[number]

/** What a character is judged by. */
export function bearerOf(
  account: Source,
  { character, weapon, weights, worn, wielder }: Each,
  expected: boolean,
) {
  const gains = wielder === "Traveler" ? account.travelerGains : undefined
  return { character, weapon, weights, worn, expected, gains }
}

/** The way the player picked to gear a character by, if any. */
export const pickedOf = (gear: GearData, key: string) =>
  Object.hasOwn(gear.picked, key) ? gear.picked[key] : undefined

/** A character's pieces in slot order, each with its score as the character wears them. */
export function scoredPieces(
  character: Character,
  weapon: Weapon | undefined,
  pieces: readonly Artifact[],
  weights: Weights | undefined,
  expected: boolean,
): GearPick[] {
  const scorer = pieceScorer(character, weapon, pieces, weights)
  if (!scorer) return []
  return SLOTS.flatMap(slot => pieces.filter(artifact => artifact.slotKey === slot)).map(
    artifact => ({
      artifact,
      score: expected ? expectedScore(scorer, artifact) : scorer.score(artifact),
    }),
  )
}

/**
 * The characters that wear a piece or have one pinned, with those ranked in a tier, from the first
 * to pick, those left out, and the character each pinned piece is for. The ranked characters pick
 * first; the rest follow by what their pieces score now, the highest first, as the characters a
 * player has built the most.
 */
export function lineUp(
  account: Source,
  gear: GearData,
  { expected }: Pick<TeamOptions, "expected">,
) {
  const order = pickOrder(gear.tiers)
  const held = heldPins(gear, account)
  const pinnedTo = new Map<Artifact, string>()
  const bench: Character[] = []
  const members = gearable(account, gear).flatMap(each => {
    const { character, weapon, weights } = each
    const found = order.indexOf(character.key)
    const kept = gear.kept.includes(character.key)
    const own = held.get(each.wielder) ?? []
    for (const piece of own) pinnedTo.set(piece, character.key)
    const pins = kept ? [] : own
    if (each.worn.length === 0 && pins.length === 0 && found < 0) {
      bench.push(character)
      return []
    }
    const rank = found < 0 ? Number.POSITIVE_INFINITY : found
    const scored = scoredPieces(character, weapon, each.worn, weights, expected)
    return [{ ...each, rank, kept, pins, scored, now: total(scored) }]
  })
  members.sort(
    (a, b) =>
      // Two unranked ones are infinitely far down alike.
      (a.rank === b.rank ? 0 : a.rank - b.rank) ||
      b.now - a.now ||
      b.character.level - a.character.level,
  )
  return { members, bench, pinnedTo }
}

/** How much more an entry's number has to be to count: less than a player would notice. */
const SOME_MORE = 1.005
/** Rolls gained that show, for BY_WEIGHTS. */
const SOME_ROLLS = 0.05

/**
 * Whether the pieces suggested are worth changing to: they come inside the ranges the player set,
 * or reach the default's least Energy Recharge, which the worn ones do not, or they do more.
 */
export function improves(member: Pick<MemberGear, "now" | "next" | "closest" | "unadvised">) {
  const { now, next, closest, unadvised } = member
  if (!next || closest || unadvised) return false
  if (now.outside > 0) return true
  if (next.short > now.short + 1e-6) return false
  if (now.short > 1e-6 && next.short <= 1e-6) return true
  if (next.kind === BY_WEIGHTS) return rollsBy(now, next) >= SOME_ROLLS
  return next.value > 0 && next.value >= now.value * SOME_MORE
}

/** Whether the pieces suggested show a lower number than those worn. */
export function lowers({ now, next }: { now: Reading; next?: Reading }) {
  return !!next && next.value < now.value * (1 - 1e-9)
}

/** How many more rolls of a stat of full weight the points are, for BY_WEIGHTS. */
const rollsBy = (now: Reading, next: Reading) => (next.value - now.value) / ROLL_POINTS

/** Whether pieces reach the default's least Energy Recharge where those worn do not. */
export const mendsRecharge = (now: Reading, next: Reading) => now.short > 1e-6 && next.short <= 1e-6

/**
 * How much more other pieces do: in percent, or in rolls for BY_WEIGHTS; none where those worn come
 * to nothing.
 */
export function changeBy(now: Reading, next: Reading) {
  if (next.kind === BY_WEIGHTS) return rollsBy(now, next)
  return now.value > 0 ? (next.value / now.value - 1) * 100 : undefined
}

/**
 * What to do about a character: change its pieces, choose between two things that each cost
 * something, or leave it as it is.
 */
export type Group = "change" | "choose" | "stay"

/**
 * The group a character is in. `loses` says a piece it wears goes to another, so it cannot stay as
 * it is. A lower number is only left to choose when nothing the player asked for costs it, or it
 * buys the Energy Recharge missing; a pinned piece goes on whatever it costs.
 */
export function groupOf(member: Omit<MemberGear, "useful">, loses = false): Group {
  const { now, next, closest, unadvised } = member
  if (closest || unadvised) return "choose"
  const changed = swaps(member)
  if (!next || changed.length === 0) return "stay"
  if (member.pins.some(slot => changed.includes(slot))) return "change"
  const lower = lowers(member)
  if (lower && now.outside <= 0 && mendsRecharge(now, next)) return "choose"
  return lower || loses || improves(member) ? "change" : "stay"
}

/** The five a character is to wear: those worn where changing them is not worth it. */
export const suggestedFive = (member: MemberGear) =>
  (groupOf(member) === "stay" ? member.worn : (member.picks ?? member.worn)).map(
    ({ artifact }) => artifact,
  )

/** The pieces with this one in its slot. */
export const withPiece = (pieces: readonly Artifact[], piece: Artifact) => [
  ...pieces.filter(({ slotKey }) => slotKey !== piece.slotKey),
  piece,
]

/** Whether a piece the character wears goes to another. */
export const losesPieces = (
  { character, worn }: Pick<MemberGear, "character" | "worn">,
  givenTo: ReadonlyMap<Artifact, string>,
) => worn.some(({ artifact }) => (givenTo.get(artifact) ?? character.key) !== character.key)

export const total = (picks: readonly GearPick[]) =>
  picks.reduce((sum, pick) => sum + pick.score, 0)

/**
 * The slots whose piece would change: another to put on, or one that goes to a character
 * picking earlier with none to take its place.
 */
export function swaps({ worn, picks }: Pick<MemberGear, "worn" | "picks">) {
  if (!picks) return []
  const at = (list: readonly GearPick[], slot: SlotKey) =>
    list.find(pick => pick.artifact.slotKey === slot)?.artifact
  return SLOTS.filter(slot => at(worn, slot) !== at(picks, slot))
}

/** A team as the worker sends it: pieces by their place among the account's artifacts. */
export type PackedTeam = {
  members: (Omit<MemberGear, "worn" | "picks"> & { worn: PackedPick[]; picks?: PackedPick[] })[]
  bench: Character[]
  givenTo: [artifact: number, characterKey: string][]
}
export type PackedPick = [artifact: number, score: number]

/** Turns pieces into their places among the account's, and back. */
export function placesOf(artifacts: readonly Artifact[]) {
  const places = new Map(artifacts.map((artifact, place) => [artifact, place]))
  const place = (artifact: Artifact) => places.get(artifact) ?? -1
  return {
    place,
    pack: (picks: readonly GearPick[]) =>
      picks.map(({ artifact, score }): PackedPick => [place(artifact), score]),
  }
}
export const unpackPicks = (picks: readonly PackedPick[], artifacts: readonly Artifact[]) =>
  picks.flatMap(([place, score]): GearPick[] => {
    const artifact = artifacts[place]
    return artifact ? [{ artifact, score }] : []
  })

/** Copies of the pieces would not be the account's own, which the page compares by identity. */
export function packTeam(
  { members, bench, givenTo }: Team,
  artifacts: readonly Artifact[],
): PackedTeam {
  const { place, pack } = placesOf(artifacts)
  return {
    members: members.map(member => ({
      ...member,
      worn: pack(member.worn),
      picks: member.picks && pack(member.picks),
    })),
    bench,
    givenTo: [...givenTo].map(([artifact, key]) => [place(artifact), key]),
  }
}

export function unpackTeam(packed: PackedTeam, artifacts: readonly Artifact[]): Team {
  const unpack = (picks: readonly PackedPick[]) => unpackPicks(picks, artifacts)
  return {
    members: packed.members.map(member => ({
      ...member,
      worn: unpack(member.worn),
      picks: member.picks && unpack(member.picks),
    })),
    bench: packed.bench,
    givenTo: new Map(
      packed.givenTo.flatMap(([place, key]) => {
        const artifact = artifacts[place]
        return artifact ? [[artifact, key]] : []
      }),
    ),
  }
}
