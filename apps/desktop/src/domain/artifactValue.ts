// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * What a piece is worth to a character: its score at the highest level. A piece below it is
 * scored by what levelling gives on average, with the lowest and highest it can end at. The
 * game upgrades a piece every four levels: with fewer than four substats an upgrade adds one,
 * drawn by weight from those the piece can still take; otherwise it raises one of the four,
 * each as likely, by one of the roll's tiers, each as likely.
 */

import type { Account } from "./account"
import { PIECE_CAP, type PieceScorer, pieceScorer } from "./artifactMark"
import type { Weights } from "./artifactMarkCharacters"
import { wielderKey } from "./builds"
import { builds as data } from "./gameBuilds"
import type { Artifact, Character, SlotKey, Weapon } from "./good"

const rolls: Record<string, Record<string, readonly number[]>> = data.substatRolls
/** The highest level by rarity. */
const TOP_LEVEL: Record<number, number> = { 1: 4, 2: 4, 3: 12, 4: 16, 5: 20 }
/** How likely each substat is to be the one added, against the others a piece can still take. */
const DRAW_WEIGHTS: Record<string, number> = {
  hp: 6,
  atk: 6,
  def: 6,
  hp_: 4,
  atk_: 4,
  def_: 4,
  enerRech_: 4,
  eleMas: 4,
  critRate_: 3,
  critDMG_: 3,
}
const DRAWN = Object.keys(DRAW_WEIGHTS)
/** The width of a bin of score when adding up what rolls can give. */
const STEP = 0.02

/** The upgrades a piece has left before its highest level. */
export function upgradesLeft({ rarity, level }: Pick<Artifact, "rarity" | "level">) {
  return Math.max(0, Math.floor(((TOP_LEVEL[rarity] ?? 0) - level + 3) / 4))
}

const EXP: Record<string, readonly number[]> = data.artifactExp

/** The EXP a piece takes to its highest level, without what it has into this one. */
export function expLeft({ rarity, level }: Pick<Artifact, "rarity" | "level">) {
  return sum((EXP[rarity] ?? []).slice(level, TOP_LEVEL[rarity]))
}

/** One way the substats not known yet can come out, in no order. */
type Draw = { chance: number; keys: readonly string[] }
/** A piece at the highest level before any roll left to chance, and what chance still decides. */
type Plan = {
  piece: Artifact
  /** The ways the substats to come can turn out; one way with none when all are known. */
  draws: readonly Draw[]
  /** How likely each substat is to be among those to come. */
  shares: readonly (readonly [string, number])[]
  /** The upgrades left once every substat is there, each raising one of them. */
  rolls: number
}

// By piece: none of it depends on the character, and a bag is valued for every one of them.
const plans = new WeakMap<Artifact, Plan>()

/** How levelling the piece goes; none for a piece at its highest level. */
function planOf(artifact: Artifact) {
  const upgrades = upgradesLeft(artifact)
  if (upgrades === 0) return undefined
  const known = plans.get(artifact)
  if (known) return known
  const { rarity, mainStatKey, substats, unactivatedSubstats } = artifact
  // A substat shown before it is active comes with the next upgrade at the value shown.
  const shown = [
    ...substats,
    ...unactivatedSubstats.slice(0, Math.min(upgrades, 4 - substats.length)),
  ]
  const left = upgrades - (shown.length - substats.length)
  const unknown = Math.max(0, Math.min(left, 4 - shown.length))
  const chances = new Map<string, number>()
  const draw = (chance: number, taken: readonly string[], added: readonly string[]) => {
    if (added.length === unknown) {
      const keys = [...added].sort().join(" ")
      chances.set(keys, (chances.get(keys) ?? 0) + chance)
      return
    }
    const options = DRAWN.filter(key => !taken.includes(key))
    const total = options.reduce((sum, key) => sum + (DRAW_WEIGHTS[key] ?? 0), 0)
    for (const key of options) {
      draw((chance * (DRAW_WEIGHTS[key] ?? 0)) / total, [...taken, key], [...added, key])
    }
  }
  draw(1, [mainStatKey, ...shown.map(substat => substat.key)], [])
  const draws = [...chances].map(([keys, chance]) => ({
    chance,
    keys: keys ? keys.split(" ") : [],
  }))
  const shares = new Map<string, number>()
  for (const { chance, keys } of draws) {
    for (const key of keys) shares.set(key, (shares.get(key) ?? 0) + chance)
  }
  const plan: Plan = {
    piece: { ...artifact, level: TOP_LEVEL[rarity] ?? artifact.level, substats: shown },
    draws,
    shares: [...shares],
    rolls: left - unknown,
  }
  plans.set(artifact, plan)
  return plan
}

const sum = (list: readonly number[]) => list.reduce((total, value) => total + value, 0)
const mean = (list: readonly number[]) => (list.length ? sum(list) / list.length : 0)
const lowest = (list: readonly number[]) => (list.length ? Math.min(...list) : 0)
const highest = (list: readonly number[]) => (list.length ? Math.max(...list) : 0)

const rollMeans = new Map<number, Map<string, number>>()

/** The average roll of a substat. */
function rollMean(rarity: number, key: string) {
  const ofRarity = rollMeans.get(rarity) ?? new Map<string, number>()
  rollMeans.set(rarity, ofRarity)
  const known = ofRarity.get(key)
  if (known !== undefined) return known
  const value = mean(rolls[rarity]?.[key] ?? [])
  ofRarity.set(key, value)
  return value
}

/** The average score the plan ends at: the score is a sum over the substats, so averages add up. */
function expected(scorer: PieceScorer, { piece, draws, shares, rolls: count }: Plan) {
  const { rarity, slotKey, mainStatKey, substats } = piece
  const gain = (key: string) => scorer.perUnit(slotKey, mainStatKey, key) * rollMean(rarity, key)
  let lines = 0
  for (const { key } of substats) lines += gain(key)
  let added = 0
  for (const [key, share] of shares) added += share * gain(key)
  const length = substats.length + (draws[0]?.keys.length ?? 0)
  const raised = length > 0 ? (count * (lines + added)) / length : 0
  // The cap is left to the end: only a piece near the best a slot can roll meets it.
  return Math.min(scorer.score(piece) + added + raised, PIECE_CAP)
}

/**
 * What the piece is worth to the scorer's character: its score at the highest level, or the
 * average of what levelling can give. Valuing a bag for every character asks for a great many.
 */
export function expectedScore(scorer: PieceScorer, artifact: Artifact) {
  const plan = planOf(artifact)
  return plan ? expected(scorer, plan) : scorer.score(artifact)
}

/**
 * The piece as levelling leaves it on average: at its highest level, each substat with the rolls
 * it can expect, those still to be drawn by how likely they are. The piece itself at that level.
 */
export function averagePiece(artifact: Artifact): Artifact {
  const plan = planOf(artifact)
  if (!plan) return artifact
  const { piece, draws, shares, rolls: count } = plan
  const length = piece.substats.length + (draws[0]?.keys.length ?? 0)
  const raised = length > 0 ? count / length : 0
  const mean = (key: string) => rollMean(piece.rarity, key)
  return {
    ...piece,
    substats: [
      ...piece.substats.map(({ key, value }) => ({ key, value: value + raised * mean(key) })),
      ...shares.map(([key, share]) => ({ key, value: share * (1 + raised) * mean(key) })),
    ],
  }
}

/**
 * One way levelling can leave the piece, at its highest level; `random` gives numbers from 0 up
 * to 1. The piece itself at that level.
 */
export function levelled(artifact: Artifact, random: () => number): Artifact {
  const plan = planOf(artifact)
  if (!plan) return artifact
  const { piece, draws, rolls: count } = plan
  const { rarity } = piece
  const oneOf = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)]
  const roll = (key: string) => oneOf(rolls[rarity]?.[key] ?? []) ?? 0
  let left = random()
  const drawn = draws.find(({ chance }) => {
    left -= chance
    return left < 0
  })
  const added = (drawn ?? draws[0])?.keys ?? []
  const substats = [
    ...piece.substats.map(substat => ({ ...substat })),
    ...added.map(key => ({ key, value: roll(key) })),
  ]
  for (let i = 0; i < count; i++) {
    const raised = oneOf(substats)
    if (raised) raised.value += roll(raised.key)
  }
  // The record of its rolls ends where the piece is now.
  return { ...piece, rolls: undefined, substats }
}

/** The score each tier of a substat's roll adds. */
type Tiers = readonly number[]

/** The plan as scores: for each way the substats can come out, what each roll can add. */
function outcomes(scorer: PieceScorer, { piece, draws }: Plan) {
  const { rarity, slotKey, mainStatKey, substats } = piece
  const tiers = new Map<string, Tiers>()
  const tiersOf = (key: string) => {
    const known = tiers.get(key)
    if (known) return known
    const perUnit = scorer.perUnit(slotKey, mainStatKey, key)
    const made = (rolls[rarity]?.[key] ?? []).map(value => value * perUnit)
    tiers.set(key, made)
    return made
  }
  const first = substats.map(substat => tiersOf(substat.key))
  return draws.map(({ chance, keys }) => {
    /** The added substats, each rolled once on appearing. */
    const added = keys.map(tiersOf)
    return { chance, added, lines: [...first, ...added] }
  })
}

export type PieceValue = {
  /** As expectedScore. */
  score: number
  /** The lowest and highest it can end at; the score itself for a piece at its highest level. */
  low: number
  high: number
}

/** What the piece is worth to the scorer's character, with the range levelling can end in. */
export function pieceValue(scorer: PieceScorer, artifact: Artifact): PieceValue {
  const plan = planOf(artifact)
  if (!plan) {
    const score = scorer.score(artifact)
    return { score, low: score, high: score }
  }
  const base = scorer.score(plan.piece)
  let low = Number.POSITIVE_INFINITY
  let high = 0
  for (const { added, lines } of outcomes(scorer, plan)) {
    low = Math.min(low, sum(added.map(lowest)) + plan.rolls * lowest(lines.map(lowest)))
    high = Math.max(high, sum(added.map(highest)) + plan.rolls * highest(lines.map(highest)))
  }
  return {
    score: expected(scorer, plan),
    low: Math.min(base + low, PIECE_CAP),
    high: Math.min(base + high, PIECE_CAP),
  }
}

/** The chance the piece ends above a score once at its highest level. */
export function chanceAbove(scorer: PieceScorer, artifact: Artifact, score: number) {
  const plan = planOf(artifact)
  if (!plan) return scorer.score(artifact) > score ? 1 : 0
  if (score >= PIECE_CAP) return 0
  const need = (score - scorer.score(plan.piece)) / STEP
  if (need < 0) return 1
  let chance = 0
  for (const { chance: share, added, lines } of outcomes(scorer, plan)) {
    let spread: number[] = [1]
    for (const tiers of added) spread = spreadBy(spread, tiers)
    const roll = lines.flat()
    for (let i = 0; i < plan.rolls; i++) spread = spreadBy(spread, roll)
    let above = 0
    for (let bin = Math.floor(need) + 1; bin < spread.length; bin++) above += spread[bin] ?? 0
    chance += share * above
  }
  return Math.min(1, chance)
}

/** The spread of gains, by bin, after one more roll that adds any of `gains`, each as likely. */
function spreadBy(spread: number[], gains: readonly number[]) {
  if (gains.length === 0) return spread
  const steps = gains.map(gain => Math.round(gain / STEP))
  const next: number[] = new Array(spread.length + Math.max(...steps)).fill(0)
  for (const [bin, share] of spread.entries()) {
    if (share === 0) continue
    for (const step of steps) next[bin + step] = (next[bin + step] ?? 0) + share / steps.length
  }
  return next
}

/** A character that artifacts can be valued for. */
export type Wearer = {
  character: Character
  scorer: PieceScorer
  /** What the piece worn in each slot is worth: one below its highest level by its average. */
  worn: Partial<Record<SlotKey, number>>
}

/**
 * Every character of the account with a score of its own, as equipped; `weights` are the
 * player's own, by character key.
 */
export function wearers(
  { characters, weapons, artifacts }: Pick<Account, "characters" | "weapons" | "artifacts">,
  weights: Readonly<Record<string, Weights>> = {},
): Wearer[] {
  const weaponOf = new Map<string, Weapon>()
  for (const weapon of weapons) {
    if (weapon.location && !weaponOf.has(weapon.location)) weaponOf.set(weapon.location, weapon)
  }
  const piecesOf = new Map<string, Artifact[]>()
  for (const artifact of artifacts) {
    if (!artifact.location) continue
    piecesOf.set(artifact.location, [...(piecesOf.get(artifact.location) ?? []), artifact])
  }
  return characters.flatMap(character => {
    const wielder = wielderKey(character.key)
    const pieces = piecesOf.get(wielder) ?? []
    const own = Object.hasOwn(weights, character.key) ? weights[character.key] : undefined
    const scorer = pieceScorer(character, weaponOf.get(wielder), pieces, own)
    if (!scorer) return []
    const worn: Wearer["worn"] = {}
    for (const piece of pieces) worn[piece.slotKey] = expectedScore(scorer, piece)
    return [{ character, scorer, worn }]
  })
}
