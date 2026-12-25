// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** The pieces of an account a character does best with under a build. */

import type { Stat, Weights } from "./artifactMarkCharacters"
import {
  ANY,
  BY_WEIGHTS,
  buildNeed,
  CURRENT,
  type GearBuild,
  type GearGoal,
  type GearNeed,
  goalOf,
  NO_NEED,
  unratedGoblet,
  wearsSets,
  wornNeed,
} from "./gear"
import {
  type Bearer,
  better,
  covers,
  type Judge,
  judgeOf,
  LENGTH,
  plus,
  type Rate,
  type Reading,
  readPieces,
  SCORE,
  type Sets,
  type Sum,
  slopes,
} from "./gearJudge"
import { improves, type Keeping, lowers, withPiece } from "./gearTeam"
import { type Artifact, SLOTS } from "./good"

/** What the search asks of a judge. */
export type Scale = Pick<
  Judge,
  "sumOf" | "start" | "value" | "ranged" | "short" | "under" | "over" | "floors" | "caps"
>

/** The pieces kept for each slot once the slopes say which look the best. */
const WIDTH = 8
/**
 * Of the ways to wear the sets of a need with several, those searched in full: the ones that come
 * out best with one item changed at a time. Told apart by the first guess alone, they lose the best
 * of them all where a range is hard to reach.
 */
const CLIMBED = 15
/** How much a roll towards the least stats asked for counts for, against the best roll. */
const EAGERNESS = [0, 1, 3, 1000]
/** How much a roll of a stat with a most counts against a piece. */
const RESTRAINT = [0, 0.5, 1, 2, 1000]

type Item = { artifact?: Artifact; sum: Sum }
/** A slot left empty, when there is no piece for it. */
const EMPTY: Item = { sum: new Float64Array(LENGTH) }
const NOWHERE: Rate = { outside: 0, short: 0, value: 0, score: 0 }

type Found = {
  pieces: Artifact[]
  at: Rate
  /** How far they are above the most asked for of each stat. */
  over: number
}

/**
 * The pieces that do best of all that meet the need in one of its ways, one a slot, in slot order;
 * none when the pieces cannot meet it. A slot with no piece at all stays empty. The pieces in
 * `held` may stay whatever their main stat. Where none are inside every range, those closest to
 * them.
 */
export function bestGear(
  judge: Scale,
  pieces: readonly Artifact[],
  need: GearNeed,
  held: readonly Artifact[] = [],
): Artifact[] | undefined {
  const slots = SLOTS.map(slot => {
    const all = pieces.filter(artifact => artifact.slotKey === slot)
    const mains = need.mains[slot] ?? []
    const fitting = all.filter(artifact => mains.includes(artifact.mainStatKey))
    const allowed =
      fitting.length > 0 ? all.filter(a => fitting.includes(a) || held.includes(a)) : all
    return allowed.map(artifact => ({ artifact, sum: judge.sumOf(artifact) }))
  })
  const search = (capped: boolean) => {
    const climbed = ({ lists, sets, loose }: Try, quick = false) =>
      climb(judge, lists, sets, capped, loose, quick)
    let tries = triesOf(judge, slots, need, capped)
    if (need.ways.length > 1 && tries.length > CLIMBED) {
      // In their order again, so that of equal ones the same wins as with them all.
      tries = tries
        .map((each, order) => ({ each, order, at: climbed(each, true).at }))
        .sort((a, b) => (better(a.at, b.at) ? -1 : better(b.at, a.at) ? 1 : a.order - b.order))
        .slice(0, CLIMBED)
        .sort((a, b) => a.order - b.order)
        .map(({ each }) => each)
    }
    let top: Found | undefined
    for (const each of tries) {
      const found = climbed(each)
      if (!top || better(found.at, top.at)) top = found
    }
    return top
  }
  // Most characters stay below the most asked for without looking at it, which is far faster.
  const found = search(false)
  if (!found || judge.caps.length === 0 || found.over === 0) return found?.pieces
  return search(true)?.pieces
}

/** One way to give the slots a need's sets: the pieces each may take, of its set or of any. */
type Try = { lists: Item[][]; sets: Sets; loose: boolean }

/** Every way to give the slots the sets of each way of the need, where there are pieces for it. */
function triesOf(judge: Scale, slots: readonly Item[][], need: GearNeed, capped: boolean): Try[] {
  const fronts = new Map<string, Item[][]>()
  /** Each slot's pieces worth a look: of one set, or of any, where a slot with none stays empty. */
  const listed = (loose: boolean, key?: string) => {
    const name = `${loose ? "+" : "-"}${key ?? ""}`
    const known = fronts.get(name)
    if (known) return known
    const kept = (items: readonly Item[]) => front(items, capped ? judge.caps : [], loose)
    const lists =
      key === undefined
        ? slots.map(items => (items.length > 0 ? kept(items) : [EMPTY]))
        : slots.map(items => kept(items.filter(({ artifact }) => artifact?.setKey === key)))
    fronts.set(name, lists)
    return lists
  }
  return need.ways.flatMap(way => {
    const free = SLOTS.length - way.reduce((sum, { count }) => sum + count, 0)
    // What the free slots add to other sets is left out of the number; the pieces found are read
    // with it. A range has to hold with it.
    const loose = free >= 2 && judge.ranged
    const sets: Sets = way.map(({ key, count }) => [key, count])
    return patterns(way.map(set => set.count)).flatMap(pattern => {
      // A free slot is -1, which is no set of the way.
      const lists = pattern.map((set, slot) => listed(loose, way[set]?.key)[slot] ?? [])
      return lists.every(list => list.length > 0) ? [{ lists, sets, loose }] : []
    })
  })
}

/** Every way to give each slot a set by its place among those needed, -1 for a free slot. */
function patterns(counts: readonly number[]): number[][] {
  const all: number[][] = []
  const walk = (pattern: number[], left: readonly number[]) => {
    const slots = SLOTS.length - pattern.length
    const missing = left.reduce((sum, count) => sum + count, 0)
    if (missing > slots) return
    if (slots === 0) {
      all.push(pattern)
      return
    }
    for (const [set, count] of left.entries()) {
      if (count > 0) walk([...pattern, set], left.with(set, count - 1))
    }
    walk([...pattern, -1], left)
  }
  walk([], counts)
  return all
}

const size = (sum: Sum) => sum.reduce((total, value) => total + value, 0)

/**
 * The pieces no other piece is at least as good as in everything; of equal ones the first. More of
 * a stat in `caps` is not better, so only a piece with as much of it stands for another; nor does
 * one of another set where that may matter.
 */
function front(items: readonly Item[], caps: readonly Sum[], bySet: boolean): Item[] {
  const capped = Array.from({ length: LENGTH }, (_, i) => i).filter(i => caps.some(cap => cap[i]))
  const standsFor = (a: Item, b: Item) =>
    covers(a.sum, b.sum) &&
    capped.every(i => a.sum[i] === b.sum[i]) &&
    (!bySet || a.artifact?.setKey === b.artifact?.setKey)
  const kept: Item[] = []
  const sized = items.map(item => ({ item, size: size(item.sum) }))
  for (const { item } of sized.sort((a, b) => b.size - a.size)) {
    if (!kept.some(each => standsFor(each, item))) kept.push(item)
  }
  return kept
}

/** What to look for the pieces with: how much a roll towards each least stat counts for. */
function eagernesses(floors: number): number[][] {
  if (floors === 0) return [[]]
  const all = EAGERNESS.map(eagerness => Array.from({ length: floors }, () => eagerness))
  if (floors === 1) return all
  // Together they leave out the picks that reach one far more easily than another.
  const each = Array.from({ length: floors }, (_, own) =>
    [
      [1000, 3],
      [3, 1],
    ].map(([mine = 0, others = 0]) =>
      Array.from({ length: floors }, (_, i) => (i === own ? mine : others)),
    ),
  )
  return [...all, ...each.flat()]
}

type State = { items: Item[]; at: Rate }

/**
 * The best pick of one item from each list: a first guess by what each stat is worth around it,
 * then one or two items changed at a time for as long as that helps, among those that look the
 * best from there. Against plain enumeration it misses the best about once in a thousand, by a
 * percent or two. Inside ranges the player set it does so a few times in a thousand with up to 15
 * pieces a slot, but about once in 30 with 40 of them, by up to six percent. The most asked for of
 * a stat is only looked at when `capped`, and the other sets the items make when `loose`. With
 * `quick` only one item is changed at a time, which is enough to tell which lists are worth the
 * rest.
 */
function climb(
  judge: Scale,
  lists: readonly Item[][],
  sets: Sets,
  capped: boolean,
  loose: boolean,
  quick = false,
): Found {
  const start = judge.start(sets)
  const add = (items: readonly (Item | undefined)[]) =>
    items.reduce((sum, item) => (item ? plus(sum, item.sum) : sum), start)
  const other = loose ? otherSets(judge, sets) : undefined
  const panel = (sum: Sum, items: readonly Item[]) => other?.(sum, items) ?? sum
  /** How these items do, if better than `than`: the number, which takes the longest, comes last. */
  const beats = (sum: Sum, items: readonly Item[], than?: Rate): Rate | undefined => {
    const all = panel(sum, items)
    const at = {
      outside: judge.under(all) + (capped ? judge.over(all) : 0),
      short: judge.short(sum),
      // Stands for the best number there can be.
      value: Number.MAX_VALUE,
      score: sum[SCORE] ?? 0,
    }
    if (than && !better(at, than)) return undefined
    at.value = judge.value(sum, sets)
    return !than || better(at, than) ? at : undefined
  }
  const rate = (items: readonly Item[]) => beats(add(items), items) ?? NOWHERE
  /** The best few of each list by what their stats are worth around these items. */
  const ranked = (items: readonly Item[], eagerness: readonly number[], restraint: number) => {
    const { slope, best } = slopes(judge, add(items), sets)
    const worths = slope.map((worth, i) => {
      const pull = judge.floors.reduce((sum, of, k) => sum + (eagerness[k] ?? 0) * (of[i] ?? 0), 0)
      const push = capped ? judge.caps.reduce((sum, of) => sum + restraint * (of[i] ?? 0), 0) : 0
      return worth + best * (pull - push)
    })
    const worth = ({ sum }: Item) => {
      let total = 0
      for (let i = 0; i < LENGTH; i++) total += (worths[i] ?? 0) * (sum[i] ?? 0)
      return total
    }
    return lists.map(list =>
      list
        .map(item => ({ item, worth: worth(item) }))
        .sort((a, b) => b.worth - a.worth)
        .slice(0, WIDTH)
        .map(({ item }) => item),
    )
  }
  const guess = (eagerness: readonly number[], restraint: number): State => {
    let items = lists.map(list => list[0] ?? EMPTY)
    let at = rate(items)
    for (let round = 0; round < 4; round++) {
      const next = ranked(items, eagerness, restraint).map(list => list[0] ?? EMPTY)
      const nextAt = rate(next)
      if (round > 0 && !better(nextAt, at)) break
      items = next
      at = nextAt
    }
    return { items, at }
  }
  /** The best change of one item, or of two unless `quick`; the same state when none helps. */
  const step = (state: State, near: readonly Item[][]): State => {
    const { items } = state
    let best = state
    for (let i = 0; i < items.length; i++) {
      for (let j = i; j < (quick ? i + 1 : items.length); j++) {
        const rest = add(items.map((item, k) => (k === i || k === j ? undefined : item)))
        for (const first of near[i] ?? []) {
          const partly = plus(rest, first.sum)
          const changed = items.with(i, first)
          for (const second of i === j ? [undefined] : (near[j] ?? [])) {
            const sum = second ? plus(partly, second.sum) : partly
            const next = second && loose ? changed.with(j, second) : changed
            const at = beats(sum, next, best.at)
            if (!at) continue
            best = { items: second ? changed.with(j, second) : changed, at }
          }
        }
      }
    }
    return best
  }
  let top: State | undefined
  for (const eagerness of eagernesses(judge.floors.length)) {
    for (const restraint of capped ? RESTRAINT : [0]) {
      let state = guess(eagerness, restraint)
      const near = ranked(state.items, eagerness, restraint)
      for (let next = step(state, near); next !== state; next = step(state, near)) state = next
      if (!top || better(state.at, top.at)) top = state
    }
  }
  const { items, at } = top ?? guess([], 0)
  return {
    pieces: items.flatMap(({ artifact }) => artifact ?? []),
    at,
    over: judge.over(panel(add(items), items)),
  }
}

/** Adds to a sum what its items' sets other than those asked for give the panel. */
function otherSets(judge: Scale, sets: Sets) {
  const none = judge.start([])
  const bonuses = new Map<string, Sum>()
  const bonusOf = (key: string) => {
    const known = bonuses.get(key)
    if (known) return known
    const bonus = judge.start([[key, 2]]).map((value, i) => value - (none[i] ?? 0))
    bonuses.set(key, bonus)
    return bonus
  }
  return (sum: Sum, items: readonly Item[]) => {
    let all = sum
    for (const [i, { artifact }] of items.entries()) {
      const key = artifact?.setKey
      if (key === undefined || sets.some(([own]) => own === key)) continue
      // Counted at the second piece of a set, so once for each.
      const before = items.slice(0, i).filter(item => item.artifact?.setKey === key).length
      if (before === 1) all = plus(all, bonusOf(key))
    }
    return all
  }
}

export type Wanted = Bearer & {
  /** The pieces that may be picked, those of the worn ones among them first. */
  pool: readonly Artifact[]
  /** The pieces pinned to the character, all in the pool: nothing else goes in their slots. */
  pins?: readonly Artifact[]
}
export type Suggestion = {
  /** How the character does with what it wears. */
  now: Reading
  /** How it would do with only the pinned pieces changed; none when it wears them all. */
  pinned?: Reading
  /**
   * The pieces suggested, in slot order; none when the pieces cannot meet the need. Those worn
   * that are still there where none are inside the ranges the player set.
   */
  picks?: Artifact[]
  /** How it would do with those. */
  next?: Reading
  /** How the pieces closest to the ranges the player set would do, where none are inside them. */
  closest?: Reading
  /** Those pieces, in slot order. */
  nearest?: Artifact[]
}

/**
 * The best pieces for a character under a need; none for a character that has no score. What is worn,
 * the pinned pieces among it, stays with its empty slots filled unless others do better, when it
 * meets the need itself. With `lenient` it does so whatever its main stats: the need was not the
 * player's choice.
 */
export function suggestGear(
  wanted: Wanted,
  need: GearNeed,
  goal: GearGoal,
  lenient = false,
): Suggestion | undefined {
  const { worn, pool } = wanted
  const judge = judgeOf(wanted, goal)
  if (!judge) return undefined
  const base = withPins(wanted)
  const before = {
    now: readPieces(judge, worn),
    ...(base.some(each => !worn.includes(each)) && { pinned: readPieces(judge, base) }),
  }
  const held = lenient ? base : []
  // A set short of pieces with the main stats asked for is completed with others.
  let asked = need
  let picks = bestGear(judge, pool, need, held)
  if (!picks) {
    asked = { ...need, mains: {} }
    picks = bestGear(judge, pool, asked, held)
  }
  if (!picks) return before
  let next = readPieces(judge, picks)
  const kept = staying(judge, base, pool, asked)
  if (kept && meets(kept, asked, pool, held)) {
    const stays = readPieces(judge, kept)
    // A pinned piece to put on is no reason to change the others for next to nothing.
    const changes = before.pinned
      ? improves({ now: stays, next, unadvised: false })
      : better(next, stays)
    if (!changes) {
      picks = kept
      next = stays
    }
  }
  if (next.outside > 0) {
    const left = inSlotOrder(base.filter(artifact => pool.includes(artifact)))
    return {
      ...before,
      picks: left,
      next: readPieces(judge, left),
      closest: next,
      nearest: picks,
    }
  }
  return { ...before, picks, next }
}

/** What is worn with the pinned pieces in their slots. */
const withPins = ({ worn, pins = [] }: Pick<Wanted, "worn" | "pins">) =>
  pins.reduce<readonly Artifact[]>(withPiece, worn)

/**
 * What is worn with its empty slots filled for the sets it makes, which a search for other sets, or
 * for any, does not count; none when nothing is worn or some of it cannot be had.
 */
function staying(
  judge: Judge,
  worn: readonly Artifact[],
  pool: readonly Artifact[],
  { mains }: GearNeed,
) {
  if (worn.length === 0 || !worn.every(artifact => pool.includes(artifact))) return undefined
  const fillers = pool.filter(each => !worn.some(piece => piece.slotKey === each.slotKey))
  if (fillers.length === 0) return inSlotOrder(worn)
  return bestGear(judge, [...worn, ...fillers], { ...wornNeed(worn), mains }, worn)
}

/** Whether pieces to stay with meet a need as bestGear reads it, among the pieces to pick from. */
function meets(
  worn: readonly Artifact[],
  need: GearNeed,
  pieces: readonly Artifact[],
  held: readonly Artifact[],
) {
  return (
    wearsSets(worn, need) &&
    SLOTS.every(slot => {
      const mains = need.mains[slot] ?? []
      const fits = (artifact: Artifact) =>
        artifact.slotKey === slot && mains.includes(artifact.mainStatKey)
      const piece = worn.find(artifact => artifact.slotKey === slot)
      // An empty slot is no answer while there is a piece to put in it.
      if (!piece) return !pieces.some(artifact => artifact.slotKey === slot)
      return mains.length === 0 || fits(piece) || held.includes(piece) || !pieces.some(fits)
    })
  )
}

/** Whether every piece has a main stat the need has for its slot. */
const fitsMains = (pieces: readonly Artifact[], { mains }: GearNeed) =>
  pieces.every(({ slotKey, mainStatKey }) => {
    const asked = mains[slotKey] ?? []
    return asked.length === 0 || asked.includes(mainStatKey)
  })

/** Whether pieces were found for all of what was asked for. */
const madeUp = ({ picks, closest }: Suggestion) => !!picks && !closest

const sameWeights = (one: Weights = {}, other: Weights = {}) =>
  ([...Object.keys(one), ...Object.keys(other)] as Stat[]).every(
    stat => (one[stat] ?? 0) === (other[stat] ?? 0),
  )

const inSlotOrder = (pieces: readonly Artifact[]) =>
  SLOTS.flatMap(slot => pieces.filter(artifact => artifact.slotKey === slot))

export type Geared = Suggestion &
  Pick<GearGoal, "limits" | "erFloor"> & {
    /** What the pieces were picked by: a build's id, CURRENT or ANY. */
    by: string
    /**
     * Whether the pieces cannot make up the build, so they were picked by another one, or by ANY, or
     * CURRENT kept.
     */
    short: boolean
    /** Whether the pinned pieces are what the build, or a range the player set, cannot be met for. */
    blocked?: boolean
    /**
     * Whether the character would do worse with the pieces suggested for the sake of a default, not of
     * anything the player chose or a range they set: they are shown, but not put on along with
     * everyone's.
     */
    unadvised: boolean
    /** What CURRENT comes to for one that is unadvised, where that is worth a change. */
    keeping?: Keeping
    /** Whether the goblet stays since the number cannot tell its worth. */
    unrated: boolean
  }

/** The player's pick among the builds after the first, and the build whose goal pieces are picked by. */
export function buildFor(builds: readonly GearBuild[], picked: string | undefined) {
  // The first build stands for none picked, whether or not it was saved as picked.
  const own = builds.slice(1).find(each => each.id === picked)
  return { own, build: own ?? builds[0] }
}

/** The build whose goal the pieces were picked by, `by` being what gearFor says they were. */
export const goalBuild = (builds: readonly GearBuild[], picked: string | undefined, by: string) =>
  builds.find(({ id }) => id === by) ?? buildFor(builds, picked).build

/**
 * The best pieces for a character by the build picked for it, its first when none is. A build is a
 * way to play and its sets are part of it: they are asked for even where the entry loses by them,
 * since what a set gives the party does not show in it. Where the pieces cannot make up the first
 * build and the player picked none, the next one like it that they can make up, main stats too,
 * inside its ranges and at no loss stands in for it. Pieces that make up neither are picked from any
 * set, by the goal of the build asked for, so a character whose pieces others took is not left
 * without; but where only stat weights judge them, which cannot see what the sets worn give, what is
 * worn stays, while no one has taken it and it is inside the ranges set, and only empty slots are
 * filled. CURRENT and ANY go by the first build's goal. The pinned pieces stay whatever they cost:
 * their loss is not the build's.
 */
export function gearFor(
  wanted: Wanted,
  builds: readonly GearBuild[],
  picked: string | undefined,
): Geared | undefined {
  const { pins = [], ...free } = wanted
  if (pins.length === 0) return gearBy(free, builds, picked)
  const pool = wanted.pool.filter(
    each => pins.includes(each) || !pins.some(({ slotKey }) => slotKey === each.slotKey),
  )
  const geared = gearBy({ ...wanted, pool }, builds, picked)
  if (!geared || !(geared.short || geared.closest)) return geared
  const without = gearBy(free, builds, picked)
  return { ...geared, blocked: !!without && !without.short && !without.closest }
}

function gearBy(
  wanted: Wanted,
  builds: readonly GearBuild[],
  picked: string | undefined,
): Geared | undefined {
  const { worn, pool, pins = [] } = wanted
  const base = withPins(wanted)
  const { own, build } = buildFor(builds, picked)
  const chosen = own !== undefined || picked === CURRENT || picked === ANY
  const free = base.length > 0 && base.every(each => pool.includes(each))
  const asked = under(wanted, build)
  // Coming inside a range the player set is worth a loss, as is what they picked.
  const loses = ({ now, pinned = now, next }: Suggestion) =>
    free && !chosen && pinned.outside <= 0 && lowers({ now: pinned, next })
  const result = (
    { goal, goblet }: Under,
    found: Suggestion | undefined,
    id: string,
    short: boolean,
  ) => {
    if (!found) return undefined
    const unadvised = loses(found)
    const { limits, erFloor } = goal
    const unrated = goblet !== undefined && (found.picks ?? base).includes(goblet)
    const geared = { ...found, by: id, short, limits, erFloor, unadvised, unrated }
    // The player picked none here, so it goes by the first build, as CURRENT does.
    return unadvised ? { ...geared, keeping: keepingSets(asked, worn, found) } : geared
  }
  const any = (short: boolean) => result(asked, asked.suggest(NO_NEED), ANY, short)
  if (picked === ANY || (!build && picked !== CURRENT)) return any(false)
  const first =
    picked === CURRENT || !build
      ? result(asked, asked.suggest(wornNeed(worn)), CURRENT, false)
      : result(asked, asked.suggest(buildNeed(build), !own), build.id, false)
  if (!first || first.picks) return first
  if (!chosen) {
    for (const other of builds.slice(1)) {
      const instead = under(wanted, other)
      // A number tells nothing of a build for something else, or picked by another one. Builds that
      // do not say what they are for may be either.
      if (!asked.goal.purpose || instead.goal.purpose !== asked.goal.purpose) continue
      const need = buildNeed(other)
      const fits = (found: Suggestion) =>
        madeUp(found) && fitsMains(found.picks?.filter(each => !pins.includes(each)) ?? [], need)
      const found = instead.suggest(need, false, fits)
      if (!found || !fits(found) || loses(found) || found.now.entry !== first.now.entry) continue
      const { weights } = asked.goal
      const weighed = found.now.kind === BY_WEIGHTS && !wanted.weights
      if (weighed && !sameWeights(weights, instead.goal.weights)) continue
      return result(instead, found, other.id, true)
    }
  }
  if (first.now.kind === BY_WEIGHTS && free) {
    const empty = pool.filter(each => !base.some(piece => piece.slotKey === each.slotKey))
    const filled = suggestGear({ ...wanted, pool: [...base, ...empty] }, NO_NEED, asked.goal)
    if (!filled?.closest) return result(asked, filled, CURRENT, true)
  }
  return any(true)
}

type Under = ReturnType<typeof under>

/** Suggesting pieces by a build's goal, the goblet it cannot rate staying where that `fits`. */
function under(wanted: Wanted, build: GearBuild | undefined) {
  const { character, pool } = wanted
  const goal = goalOf(character, build)
  const goblet = unratedGoblet(character.key, withPins(wanted), build)
  const suggest = (need: GearNeed, lenient = false, fits = madeUp) => {
    if (goblet && pool.includes(goblet)) {
      const rest = pool.filter(each => each === goblet || each.slotKey !== "goblet")
      const found = suggestGear({ ...wanted, pool: rest }, need, goal, lenient)
      if (found && fits(found)) return found
    }
    return suggestGear(wanted, need, goal, lenient)
  }
  return { goal, goblet, suggest }
}

/** What keeping the sets worn comes to where that is worth a change, and not just what was found. */
function keepingSets(
  { suggest }: Under,
  worn: readonly Artifact[],
  { picks: other = [], pinned }: Suggestion,
): Keeping | undefined {
  const need = wornNeed(worn)
  // With a pinned piece to put on, a change is due whatever it brings.
  if (!pinned && need.ways.every(way => way.length === 0)) return undefined
  const found = suggest(need)
  if (!found?.next || found.closest) return undefined
  if (!pinned && !improves({ ...found, unadvised: false })) return undefined
  const { now, next, picks = [] } = found
  if (picks.every(each => other.includes(each))) return undefined
  return { now, next, swaps: picks.filter(each => !worn.includes(each)).length }
}
