// SPDX-License-Identifier: MIT
// Copyright (c) 2023 Yoimiya
// Changes copyright (c) 2026 Capybara_sea
// Modified from models/artis/ArtisMark.js, models/artis/ArtisMarkCfg.js and
// resources/meta-gs/artifact/extra.js of https://github.com/yoimiya-kokomi/miao-plugin at
// af93a8fe6d1aa1c1b74efa7ee94c6832068d8178. See THIRD_PARTY_NOTICES.md.

/**
 * miao-plugin's artifact score: each stat weighted 0 to 100 for the character, a piece scored
 * against the best piece its slot can roll (66), the set as the sum of its pieces. The weights
 * are the character's own, changed by its particular rule (artifactMarkCharacters.ts) and then by
 * the rules for everyone (some weapons and Emblem of Severed Fate).
 */

import { builds as data } from "@/domain/gameBuilds"
import { type Cause, characterWeights, type Stat, type Weights } from "./artifactMarkCharacters"
import { elementOf, mainStatValue } from "./builds"
import type { Artifact, Character, SlotKey, Weapon } from "./good"
import { characterStats, weaponStats } from "./stats"

type Rule = {
  base: { hp: number; atk: number; def: number }
  weights?: Weights
}

const table: Record<string, Rule> = data.markRules

/** The highest roll of each substat (and the same scale for the rest), in GOOD's units. */
const BASIC = 3.885
const ROLL: Record<Stat, number> = {
  atk: BASIC * 1.5,
  atkPlus: BASIC * 5,
  def: BASIC * 1.875,
  defPlus: BASIC * 6,
  hp: BASIC * 1.5,
  hpPlus: BASIC * 1.875 * 41,
  cpct: BASIC,
  cdmg: BASIC * 2,
  mastery: BASIC * 6,
  recharge: BASIC / 0.6,
  dmg: BASIC * 1.5,
  phy: BASIC * 1.875,
  heal: (BASIC * 1.5) / 1.3,
}
const FLAT: readonly [Stat, "hp" | "atk" | "def"][] = [
  ["hpPlus", "hp"],
  ["atkPlus", "atk"],
  ["defPlus", "def"],
]
/** The stats with a weight of their own. */
export const WEIGHTED: readonly Stat[] = [
  "hp",
  "atk",
  "def",
  "cpct",
  "cdmg",
  "mastery",
  "recharge",
  "dmg",
  "phy",
  "heal",
]
const SUBSTATS: readonly Stat[] = [
  "atk",
  "atkPlus",
  "def",
  "defPlus",
  "hp",
  "hpPlus",
  "mastery",
  "recharge",
  "cpct",
  "cdmg",
]
/** The main stats sands, goblet and circlet can have. */
const MAIN_STATS: Partial<Record<SlotKey, readonly Stat[]>> = {
  sands: ["atk", "def", "hp", "mastery", "recharge"],
  goblet: ["atk", "def", "hp", "mastery", "dmg", "phy"],
  circlet: ["atk", "def", "hp", "mastery", "heal", "cpct", "cdmg"],
}
/** The fixed main stats, never also substats. */
const FIXED_MAIN: Partial<Record<SlotKey, Stat>> = { flower: "hpPlus", plume: "atkPlus" }
const DEFAULT_WEIGHTS: Weights = {
  atk: 75,
  cpct: 100,
  cdmg: 100,
  dmg: 100,
  phy: 100,
}
const DEFAULT_BASE = { hp: 14000, atk: 230, def: 700 }
/** The piece score of the best piece a slot can roll, and the cap. */
const PIECE_BEST = 66
export const PIECE_CAP = 70
const GRADES: readonly [string, number][] = [
  ["D", 7],
  ["C", 14],
  ["B", 21],
  ["A", 28],
  ["S", 35],
  ["SS", 42],
  ["SSS", 49],
  ["ACE", 56],
]

/** Weapons that make their stat count for characters that value ATK: R1 and R5 additions. */
const WEAPON_BOOSTS: Record<string, { stat: Stat; low: number; high: number }> = {
  PrimordialJadeCutter: { stat: "hp", low: 15, high: 30 },
  HuntersPath: { stat: "mastery", low: 10, high: 20 },
  EngulfingLightning: { stat: "recharge", low: 10, high: 20 },
  StaffOfHoma: { stat: "hp", low: 10, high: 18 },
}
const FAVONIUS = /^Favonius(Sword|Greatsword|Lance|Warbow|Codex)$/
const EMBLEM = "EmblemOfSeveredFate"

/** What a stat is worth: points per unit of the stat, and its weight on miao-plugin's scale. */
type Valued = { points: number; weight: number }

export type MarkRules = {
  /** The weights scored by, 0 to 100, by miao-plugin's stat name; zero weights left out. */
  weights: Weights
  /** What changed them from the character's usual ones. */
  applied: Cause[]
  /** miao-plugin has no weights for the character yet: its defaults, for ATK and crit, are used. */
  generic: boolean
  /** The player's own weights, which no rule changes. */
  custom?: true
}

/** rolls: of the highest tier, as average ones (85%); effective: those rolls times the weight. */
export type SubstatMark = {
  key: string
  /** 0 to 100; a flat stat's is its share of the percentage's. */
  weight: number
  points: number
  rolls: number
  effective: number
}
export type PieceMark = {
  slotKey: SlotKey
  score: number
  grade: string
  substats: SubstatMark[]
  /** Whether the main stat is worth at least two thirds of the slot's best for the character. */
  mainFits: boolean
}
export type ArtifactMarks = {
  rules: MarkRules
  pieces: PieceMark[]
  total: number
  grade: string
}

/**
 * The weights a character's artifacts are scored by, with every rule applied; `custom` weights
 * are the player's own, taken as they are.
 */
export function markRules(
  character: Character,
  weapon: Weapon | undefined,
  artifacts: readonly Artifact[],
  custom?: Weights,
): MarkRules {
  if (custom) return { weights: custom, applied: [], generic: false, custom: true }
  const rule = Object.hasOwn(table, character.key) ? table[character.key] : undefined
  const own = rule?.weights ?? DEFAULT_WEIGHTS
  const generic = !rule?.weights
  const stats = characterStats(character, weapon, artifacts)
  const counts = new Map<string, number>()
  for (const { setKey } of artifacts) counts.set(setKey, (counts.get(setKey) ?? 0) + 1)
  const fours = new Set([...counts].filter(([, count]) => count >= 4).map(([key]) => key))
  const change = stats
    ? characterWeights(character.key, own, {
        constellation: character.constellation,
        stats,
        weapon: weapon?.key,
        weaponStat: weapon && weaponStats(weapon)?.sub?.key,
        fours,
        mains: Object.fromEntries(artifacts.map(a => [a.slotKey, a.mainStatKey])),
      })
    : { weights: own, causes: [] }
  if (change.fixed) return { weights: change.weights, applied: change.causes, generic }
  const weights = { ...change.weights }
  const applied = [...change.causes]
  const refinement = weapon?.refinement ?? 1
  const boost = weapon && WEAPON_BOOSTS[weapon.key]
  if (boost && (weights.atk ?? 0) > 0 && (weights[boost.stat] ?? 0) !== 100) {
    const plus = boost.low + ((boost.high - boost.low) * (refinement - 1)) / 4
    weights[boost.stat] = Math.min(Math.round((weights[boost.stat] ?? 0) + plus), 100)
    applied.push({ weapon: weapon.key })
  }
  const top = Math.max(weights.atk ?? 0, weights.hp ?? 0, weights.def ?? 0, weights.mastery ?? 0)
  if (fours.has(EMBLEM) && (weights.recharge ?? 0) < top) {
    weights.recharge = Math.min(Math.round((weights.recharge ?? 0) + 75), top)
    applied.push({ set: EMBLEM })
  }
  if (weapon && FAVONIUS.test(weapon.key) && (weights.cpct ?? 0) < 100) {
    weights.cpct = 100
    applied.push({ weapon: weapon.key })
  }
  return { weights, applied, generic }
}

/** A character's weights as a score for any piece, worn or not. */
export type PieceScorer = {
  rules: MarkRules
  mark: (artifact: Artifact) => PieceMark
  /** The score alone, as `mark` gives it: valuing a bag asks for a great many. */
  score: (artifact: Artifact) => number
  /** What a unit of a substat adds to the score of a piece of this slot and main stat, below the cap. */
  perUnit: (slotKey: SlotKey, mainStatKey: string, substatKey: string) => number
  /** What a unit of a stat is worth before it is set against a slot's best: its weight by rolls. */
  points: (statKey: string) => number
}

/** Scores a character's artifacts; none for the Manekins, whom miao-plugin does not score. */
export function artifactMarks(
  character: Character,
  weapon: Weapon | undefined,
  artifacts: readonly Artifact[],
  custom?: Weights,
): ArtifactMarks | undefined {
  const scorer = pieceScorer(character, weapon, artifacts, custom)
  if (!scorer) return undefined
  const pieces = artifacts.map(scorer.mark)
  const total = pieces.reduce((sum, piece) => sum + piece.score, 0)
  return { rules: scorer.rules, pieces, total, grade: gradeOf(total / 5) }
}

/** The scorer of a character as equipped; none for the Manekins. */
export function pieceScorer(
  character: Character,
  weapon: Weapon | undefined,
  artifacts: readonly Artifact[],
  custom?: Weights,
): PieceScorer | undefined {
  const { key: characterKey } = character
  if (characterKey.startsWith("Manekin")) return undefined
  const rules = markRules(character, weapon, artifacts, custom)
  const base =
    (Object.hasOwn(table, characterKey) ? table[characterKey]?.base : undefined) ?? DEFAULT_BASE
  const element = elementOf(characterKey)
  const valued = new Map<Stat, Valued>()
  for (const stat of WEIGHTED) {
    const weight = rules.weights[stat]
    if (weight) valued.set(stat, { points: weight / ROLL[stat], weight })
  }
  for (const [flat, of] of FLAT) {
    const weight = rules.weights[of]
    if (!weight) continue
    // A flat stat counts as that share of the base, ATK's with a weapon's taken as 520.
    const baseStat = base[of] + (of === "atk" ? 520 : 0)
    valued.set(flat, {
      points: (weight / ROLL[of] / baseStat) * 100,
      weight: ((weight * ROLL[flat]) / ROLL[of] / baseStat) * 100,
    })
  }
  const weightOf = (stat: Stat | undefined) => (stat && valued.get(stat)?.weight) || 0
  const statOf = (key: string) => goodToStat(key, element, characterKey)
  // Kept by slot and main stat: valuing a bag asks for the same few a great many times.
  const scales = new Map<SlotKey, Map<Stat | undefined, Scale>>()
  const scaleOf = (slotKey: SlotKey, main: Stat | undefined) => {
    const ofSlot = scales.get(slotKey) ?? new Map<Stat | undefined, Scale>()
    scales.set(slotKey, ofSlot)
    const scale = ofSlot.get(main) ?? slotScale(slotKey, main, valued, weightOf)
    ofSlot.set(main, scale)
    return scale
  }
  const pointsOf = (stat: Stat | undefined) => (stat && valued.get(stat)?.points) || 0
  return {
    rules,
    mark: artifact => pieceMark(artifact, statOf, pointsOf, scaleOf),
    score: artifact => {
      const main = statOf(artifact.mainStatKey)
      let points = mainPoints(artifact, pointsOf(main))
      for (const { key, value } of artifact.substats) points += pointsOf(statOf(key)) * value
      return scoreOf(points, scaleOf(artifact.slotKey, main))
    },
    perUnit: (slotKey, mainStatKey, substatKey) => {
      const { fit, best } = scaleOf(slotKey, statOf(mainStatKey))
      const points = pointsOf(statOf(substatKey))
      return best > 0 ? ((points * (1 + fit)) / 2 / best) * PIECE_BEST : 0
    },
    points: key => pointsOf(statOf(key)),
  }
}

/** The points of the main stat at the piece's level; none for flower and plume, whose is fixed. */
function mainPoints({ slotKey, rarity, mainStatKey, level }: Artifact, points: number) {
  if (!MAIN_STATS[slotKey]) return 0
  return points * ((mainStatValue(rarity, mainStatKey, level) ?? 0) / 4)
}

function scoreOf(points: number, { fit, best }: Scale) {
  return best > 0 ? Math.min(((points * (1 + fit)) / 2 / best) * PIECE_BEST, PIECE_CAP) : 0
}

function pieceMark(
  artifact: Artifact,
  statOf: (key: string) => Stat | undefined,
  pointsOf: (stat: Stat | undefined) => number,
  scaleOf: (slotKey: SlotKey, main: Stat | undefined) => Scale,
): PieceMark {
  const { slotKey, mainStatKey } = artifact
  const main = statOf(mainStatKey)
  const scale = scaleOf(slotKey, main)
  const { mainFits, weightOf } = scale
  let points = mainPoints(artifact, pointsOf(main))
  const substats = artifact.substats.map(({ key, value }) => {
    const stat = statOf(key)
    const subPoints = pointsOf(stat) * value
    points += subPoints
    return {
      key,
      weight: weightOf(stat),
      points: subPoints,
      rolls: stat ? value / ROLL[stat] / 0.85 : 0,
      effective: subPoints / 85,
    }
  })
  const score = scoreOf(points, scale)
  return { slotKey, score, grade: gradeOf(score), substats, mainFits }
}

type Scale = ReturnType<typeof slotScale>

/** How a slot with this main stat is scored: the main stat's fit, and the points of the best piece. */
function slotScale(
  slotKey: SlotKey,
  main: Stat | undefined,
  valued: Map<Stat, Valued>,
  weightOf: (stat: Stat | undefined) => number,
) {
  const options = MAIN_STATS[slotKey]
  let fit = 1
  let mainFits = true
  let best = bestPiece(slotKey, valued, weightOf)
  if (options) {
    const top = Math.max(0, ...options.map(weightOf))
    mainFits = weightOf(main) * 3 >= top * 2
    if (main !== "recharge" && top > 0) {
      fit = Math.max(0, Math.min(1, weightOf(main) / top))
      if ((main === "atk" || main === "hp" || main === "def") && weightOf(main) >= 75) fit = 1
    }
    best = Math.max(best, mainBest(main, valued, weightOf))
  }
  return { fit, best, mainFits, weightOf }
}

/** The raw points of the best piece for a slot, with the best main stat it can have. */
function bestPiece(slotKey: SlotKey, valued: Map<Stat, Valued>, weightOf: (s?: Stat) => number) {
  const options = MAIN_STATS[slotKey]
  if (!options) return bestSubstats(valued, FIXED_MAIN[slotKey])
  // Among equal weights miao-plugin picks the one listed last.
  const main = [...options]
    .reverse()
    .filter(stat => valued.has(stat))
    .sort((a, b) => weightOf(b) - weightOf(a))[0]
  return (main ? weightOf(main) * 2 : 0) + bestSubstats(valued, main ?? options[0])
}

/** As bestPiece, with this main stat: one off the slot's best can free a better substat. */
function mainBest(
  main: Stat | undefined,
  valued: Map<Stat, Valued>,
  weightOf: (s?: Stat) => number,
) {
  return weightOf(main) * 2 + bestSubstats(valued, main)
}

/** The four most valued substats other than the main stat: the first rolled six times. */
function bestSubstats(valued: Map<Stat, Valued>, main: Stat | undefined) {
  return SUBSTATS.filter(stat => stat !== main && valued.has(stat))
    .map(stat => valued.get(stat)?.weight ?? 0)
    .sort((a, b) => b - a)
    .slice(0, 4)
    .reduce((sum, weight, index) => sum + weight * (index === 0 ? 6 : 1), 0)
}

const GOOD_STATS: Record<string, Stat> = {
  hp_: "hp",
  hp: "hpPlus",
  atk_: "atk",
  atk: "atkPlus",
  def_: "def",
  def: "defPlus",
  critRate_: "cpct",
  critDMG_: "cdmg",
  eleMas: "mastery",
  enerRech_: "recharge",
  physical_dmg_: "phy",
  heal_: "heal",
}

/** A GOOD stat key as miao-plugin's; elemental DMG counts only for the character's element, any for Varka. */
function goodToStat(
  key: string,
  element: string | undefined,
  characterKey: string,
): Stat | undefined {
  if (element && key === `${element}_dmg_`) return "dmg"
  if (characterKey === "Varka" && key.endsWith("_dmg_") && key !== "physical_dmg_") return "dmg"
  return GOOD_STATS[key]
}

export function gradeOf(score: number) {
  return GRADES.find(([, below]) => score < below)?.[0] ?? "MAX"
}

/** The grades from the highest down. */
export const GRADE_NAMES: readonly string[] = ["MAX", ...GRADES.map(([grade]) => grade).reverse()]

/** The lowest score of a grade: what the grade below it ends under. */
export const gradeFloor = (grade: string) =>
  [0, ...GRADES.map(([, below]) => below)].reverse()[GRADE_NAMES.indexOf(grade)] ?? 0

/** The GOOD stat key a weight is shown by; none for the elemental DMG of a character without an element. */
export function weightKey(stat: Stat, characterKey: string) {
  return stat === "dmg" ? elementDmg(characterKey) : STAT_KEYS[stat]
}

function elementDmg(characterKey: string) {
  const element = elementOf(characterKey)
  return element && `${element}_dmg_`
}

/** The weights as GOOD stat keys, heaviest first, for showing which stats count. */
export function weightedStats(rules: MarkRules, characterKey: string) {
  return WEIGHTED.flatMap(stat => {
    const weight = rules.weights[stat]
    const key = weightKey(stat, characterKey)
    return weight && key ? [{ key, weight }] : []
  }).sort((a, b) => b.weight - a.weight)
}

const STAT_KEYS: Partial<Record<Stat, string>> = Object.fromEntries(
  Object.entries(GOOD_STATS).map(([key, stat]) => [stat, key]),
)
