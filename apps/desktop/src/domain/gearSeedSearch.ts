// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** Finding the pieces worth levelling. As gearSoloSearch.ts, only the gear worker imports it. */

import { averagePiece, levelled, upgradesLeft } from "./artifactValue"
import { type GearData, type GearNeed, wearsSets } from "./gear"
import { type Judge, plus, type Rate, type Reading, readPieces, setsOf } from "./gearJudge"
import { heldPins } from "./gearPins"
import type { CharacterSeeds, Seed, SeedGain, SeedSlot } from "./gearSeeds"
import { alone, basisOf } from "./gearSoloSearch"
import { changeBy, gearable, type Source, suggestedFive } from "./gearTeam"
import { type Artifact, SLOTS } from "./good"

/** How many ways to level each piece are tried; none of the first few doing more rules it out. */
const TRIES = 240
const FIRST_TRIES = 60
/** How much more a number has to be to count. */
const MORE = 1.001
/** A part of a roll this small is rounding. */
const SAME_ROLLS = 1e-6
/** Energy Recharge that shows, in percent. */
const SOME_RECHARGE = 0.05

/**
 * Whether pieces do more than others, in the order pieces are picked by: inside the ranges the
 * player set, then closer to the Energy Recharge needed, then a higher number.
 */
export function stronger(from: Omit<Rate, "score">, to: Omit<Rate, "score">) {
  if (to.outside > SAME_ROLLS) return false
  if (from.outside > SAME_ROLLS) return true
  if (Math.abs(to.short - from.short) > SAME_ROLLS) return to.short < from.short
  return to.value > from.value * MORE
}

/** Random numbers that are the same each time for the same text (FNV-1a, then mulberry32). */
function randomOf(text: string) {
  let state = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    state = Math.imul(state ^ text.charCodeAt(i), 0x01000193)
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

/** A chance by a hair over or under the least one is not to come and go with nothing changed. */
const randomFor = (characterKey: string, { guid, ...artifact }: Artifact) => {
  const { setKey, slotKey, mainStatKey, level, substats } = artifact
  const lines = substats.map(({ key, value }) => `${key}${value}`)
  return randomOf([characterKey, guid, setKey, slotKey, mainStatKey, level, ...lines].join())
}

/** The pieces worth levelling for a character; none for one without a score. */
export function seedsOf(
  account: Source,
  gear: GearData,
  characterKey: string,
): CharacterSeeds | undefined {
  const each = gearable(account, gear).find(({ character }) => character.key === characterKey)
  if (!each) return undefined
  const held = heldPins(gear, account)
  const { pool, member } = alone(account, gear, held, each, { lend: false, expected: false })
  const basis = member && basisOf(account, gear, each, member, false)
  if (!basis) return undefined
  const { judge, need } = basis
  const five = suggestedFive(member)
  const none = { by: member.by, kind: member.now.kind, five, slots: [] }
  if (five.length < SLOTS.length) return none
  // Against the pieces as they are now, one still to be levelled itself would be beaten too easily.
  const base = five.map(averagePiece)
  const from = readPieces(judge, base)
  const search = { characterKey, judge, need, base, from, erFloor: member.erFloor }
  const along = alongWith(five, search, () => {
    const levelledUp = alone(account, gear, held, each, { lend: false, expected: true }).member
    return levelledUp ? suggestedFive(levelledUp) : []
  })
  const slots = five.flatMap((current): SeedSlot[] => {
    const slot = current.slotKey
    // The number cannot tell the worth of such a goblet.
    if (slot === "goblet" && member.unrated) return []
    const mains = need.mains[slot] ?? []
    const candidates = pool.filter(
      artifact =>
        artifact !== current &&
        artifact.slotKey === slot &&
        artifact.rarity === 5 &&
        upgradesLeft(artifact) > 0 &&
        (mains.length === 0 || mains.includes(artifact.mainStatKey)),
    )
    const seeds = candidates.map((artifact): Seed => {
      const together = along.pieces.includes(artifact) ? along.gain : undefined
      return { artifact, ...chanceOf(artifact, search), ...(together && { together }) }
    })
    return [{ slot, current, seeds }]
  })
  const inOrder = SLOTS.flatMap(slot => slots.filter(each => each.slot === slot))
  return { ...none, kind: from.kind, slots: inOrder }
}

type Search = {
  characterKey: string
  judge: Judge
  need: GearNeed
  /** The five suggested, each at its highest level, and how they do. */
  base: readonly Artifact[]
  from: Reading
  erFloor: number | undefined
}

/** How often a piece does more once levelled, and how much more it then does. */
function chanceOf(artifact: Artifact, search: Search): Pick<Seed, "chance" | "gain"> {
  const { characterKey, judge, need, base, from } = search
  const others = base.filter(({ slotKey }) => slotKey !== artifact.slotKey)
  const pieces = [...others, artifact]
  if (breaksSets(base, pieces, need)) return { chance: 0 }
  const sets = setsOf(pieces)
  const rest = others.reduce((sum, piece) => plus(sum, judge.sumOf(piece)), judge.start(sets))
  const random = randomFor(characterKey, artifact)
  let times = 0
  let by = 0
  let recharge = 0
  for (let i = 0; i < TRIES; i++) {
    if (i === FIRST_TRIES && times === 0) return { chance: 0 }
    const sum = plus(rest, judge.sumOf(levelled(artifact, random)))
    const outside = judge.under(sum) + judge.over(sum)
    const rate = { outside, short: judge.short(sum), value: judge.value(sum, sets) }
    if (!stronger(from, rate)) continue
    // A full reading takes twice as long, and only the Energy Recharge made up needs one.
    const gain = gainOf(
      search,
      from.short > SAME_ROLLS ? judge.read(sum, sets) : { ...from, ...rate },
    )
    times += 1
    by += gain.by
    recharge += gain.recharge ?? 0
  }
  if (times === 0) return { chance: 0 }
  return { chance: times / TRIES, gain: gainFrom(by / times, recharge / times) }
}

const breaksSets = (from: readonly Artifact[], to: readonly Artifact[], need: GearNeed) =>
  wearsSets(from, need) && !wearsSets(to, need)

const gainFrom = (by: number, recharge: number): SeedGain => ({
  by,
  ...(recharge >= SOME_RECHARGE && { recharge }),
})

function gainOf({ from, erFloor }: Pick<Search, "from" | "erFloor">, to: Reading) {
  const enough = (reading: Reading) => Math.min(reading.stats.enerRech_, erFloor ?? 0)
  return gainFrom(changeBy(from, to) ?? 0, from.short > SAME_ROLLS ? enough(to) - enough(from) : 0)
}

/**
 * The pieces that do more only together: those below their highest level among the five suggested
 * when such pieces count by what levelling gives on average, where more than one of them is new.
 */
function alongWith(
  five: readonly Artifact[],
  search: Search,
  asLevelled: () => Artifact[],
): { pieces: Artifact[]; gain?: SeedGain } {
  const { judge, need, base, from } = search
  const others = asLevelled()
  const changed = others.filter(artifact => !five.includes(artifact))
  const pieces = changed.filter(artifact => upgradesLeft(artifact) > 0)
  if (changed.length < 2 || pieces.length === 0) return { pieces: [] }
  const levelledUp = others.map(averagePiece)
  const to = readPieces(judge, levelledUp)
  if (breaksSets(base, levelledUp, need) || !stronger(from, to)) return { pieces: [] }
  return { pieces, gain: gainOf(search, to) }
}
