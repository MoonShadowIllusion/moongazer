// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { type PieceScorer, pieceScorer } from "./artifactMark"
import {
  chanceAbove,
  expectedScore,
  expLeft,
  levelled,
  pieceValue,
  upgradesLeft,
  wearers,
} from "./artifactValue"
import { builds } from "./gameBuilds"
import type { Artifact, Character, Substat } from "./good"

const rolls: Record<string, Record<string, readonly number[]>> = builds.substatRolls
const tiers = (rarity: number, key: string) => rolls[rarity]?.[key] ?? []

function piece(level: number, substats: Substat[], more: Partial<Artifact> = {}): Artifact {
  return {
    setKey: "CrimsonWitchOfFlames",
    slotKey: "flower",
    level,
    rarity: 5,
    mainStatKey: "hp",
    location: "",
    lock: false,
    substats,
    unactivatedSubstats: [],
    astralMark: false,
    elixirCrafted: false,
    ...more,
  }
}

function hero(key: string): Character {
  return { key, level: 90, ascension: 6, constellation: 0, talent: { auto: 1, skill: 1, burst: 1 } }
}

function scorerOf(key: string): PieceScorer {
  const scorer = pieceScorer(hero(key), undefined, [])
  if (!scorer) throw new Error("no scorer")
  return scorer
}

const FOUR: Substat[] = [
  { key: "critRate_", value: 3.5 },
  { key: "critDMG_", value: 7 },
  { key: "atk", value: 16 },
  { key: "def_", value: 5.8 },
]

/** Every way the upgrades left can raise the four substats, as finished pieces, each as likely. */
function finished(artifact: Artifact, upgrades: number): Artifact[] {
  let pieces = [{ ...artifact, level: 20 }]
  for (let i = 0; i < upgrades; i++) {
    pieces = pieces.flatMap(each =>
      each.substats.flatMap((substat, index) =>
        tiers(each.rarity, substat.key).map(value => ({
          ...each,
          substats: each.substats.map((other, at) =>
            at === index ? { ...other, value: other.value + value } : other,
          ),
        })),
      ),
    )
  }
  return pieces
}

describe("upgradesLeft", () => {
  it("counts one upgrade every four levels up to the highest", () => {
    expect(upgradesLeft({ rarity: 5, level: 0 })).toBe(5)
    expect(upgradesLeft({ rarity: 5, level: 3 })).toBe(5)
    expect(upgradesLeft({ rarity: 5, level: 4 })).toBe(4)
    expect(upgradesLeft({ rarity: 5, level: 20 })).toBe(0)
    expect(upgradesLeft({ rarity: 4, level: 0 })).toBe(4)
  })
})

describe("expLeft", () => {
  it("adds up the levels to the highest", () => {
    const [first = 0] = builds.artifactExp[5]
    expect(expLeft({ rarity: 5, level: 0 }) - expLeft({ rarity: 5, level: 1 })).toBe(first)
    expect(expLeft({ rarity: 5, level: 20 })).toBe(0)
    expect(expLeft({ rarity: 4, level: 16 })).toBe(0)
  })
})

describe("levelled", () => {
  /** Evenly spread numbers, the same each run. */
  function numbers() {
    let state = 0
    return () => {
      state = (state + 0.6180339887498949) % 1
      return state
    }
  }

  it("is the piece itself at the highest level", () => {
    const done = piece(20, FOUR)
    expect(levelled(done, numbers())).toBe(done)
  })

  it("gives a piece at the highest level with four substats, none twice", () => {
    const random = numbers()
    const three = piece(0, FOUR.slice(0, 3), { rolls: "011121" })
    for (let i = 0; i < 50; i++) {
      const { level, substats, rolls } = levelled(three, random)
      expect(level).toBe(20)
      expect(rolls).toBeUndefined()
      expect(new Set(substats.map(({ key }) => key)).size).toBe(4)
      expect(substats.some(({ key }) => key === "hp")).toBe(false)
    }
    expect(three.substats).toEqual(FOUR.slice(0, 3))
  })

  it("ends above a score as often as chanceAbove has it", () => {
    const scorer = scorerOf("HuTao")
    const three = piece(4, FOUR.slice(0, 3))
    const { score } = pieceValue(scorer, three)
    // A linear generator, since the evenly spread numbers follow a pattern from one to the next.
    let state = 1
    const random = () => {
      state = (state * 48271) % 2147483647
      return state / 2147483647
    }
    let above = 0
    for (let i = 0; i < 20000; i++) if (scorer.score(levelled(three, random)) > score) above += 1
    expect(above / 20000).toBeCloseTo(chanceAbove(scorer, three, score), 1)
  })
})

describe("pieceValue", () => {
  it("is the score itself at the highest level", () => {
    const scorer = scorerOf("HuTao")
    const artifact = piece(20, FOUR)
    const { score } = scorer.mark(artifact)
    expect(pieceValue(scorer, artifact)).toEqual({ score, low: score, high: score })
  })

  it("averages every way two upgrades can go", () => {
    const scorer = scorerOf("HuTao")
    const artifact = piece(12, FOUR)
    const scores = finished(artifact, 2).map(each => scorer.mark(each).score)
    const value = pieceValue(scorer, artifact)
    expect(scores).toHaveLength(256)
    expect(value.score).toBeCloseTo(scores.reduce((a, b) => a + b, 0) / scores.length, 6)
    expect(value.low).toBeCloseTo(Math.min(...scores), 6)
    expect(value.high).toBeCloseTo(Math.max(...scores), 6)
  })

  it("counts the main stat at the highest level", () => {
    const scorer = scorerOf("HuTao")
    const sands = { slotKey: "sands", mainStatKey: "hp_" } as const
    const low = pieceValue(scorer, piece(16, FOUR, sands))
    const done = scorer.mark(piece(20, FOUR, sands)).score
    expect(low.low).toBeGreaterThanOrEqual(done)
    expect(low.low).toBeLessThan(done + 0.5)
  })

  it("takes a substat shown before it is active as the next upgrade", () => {
    const scorer = scorerOf("HuTao")
    const three = FOUR.slice(0, 3)
    const shown = piece(0, three, { unactivatedSubstats: [{ key: "hp_", value: 5.8 }] })
    const active = piece(4, [...three, { key: "hp_", value: 5.8 }])
    expect(pieceValue(scorer, shown)).toEqual(pieceValue(scorer, active))
  })

  it("draws an unknown fourth substat by weight", () => {
    const scorer = scorerOf("HuTao")
    // Four stars, one upgrade left: it adds the fourth substat and nothing more.
    const three = piece(12, FOUR.slice(0, 3), { rarity: 4 })
    const weights: Record<string, number> = {
      hp_: 4,
      atk_: 4,
      def_: 4,
      enerRech_: 4,
      eleMas: 4,
      def: 6,
      critRate_: 0,
    }
    const options = ["hp_", "atk_", "def_", "enerRech_", "eleMas", "def"]
    const total = options.reduce((sum, key) => sum + (weights[key] ?? 0), 0)
    let expected = 0
    for (const key of options) {
      const values = tiers(4, key)
      for (const value of values) {
        const done = { ...three, level: 16, substats: [...three.substats, { key, value }] }
        expected += ((weights[key] ?? 0) / total / values.length) * scorer.mark(done).score
      }
    }
    expect(pieceValue(scorer, three).score).toBeCloseTo(expected, 6)
  })
})

/** The substats a piece can still take, with how likely each is drawn against the others. */
const WEIGHTS: Record<string, number> = {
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

/** Every piece the upgrades left can end as, levelled the way the game does it, with its chance. */
function ends(artifact: Artifact, upgrades: number): { chance: number; piece: Artifact }[] {
  let all = [{ chance: 1, piece: { ...artifact, level: artifact.rarity === 4 ? 16 : 12 } }]
  for (let i = 0; i < upgrades; i++) {
    all = all.flatMap(({ chance, piece: each }) => {
      if (each.substats.length < 4) {
        const taken = [each.mainStatKey, ...each.substats.map(substat => substat.key)]
        const options = Object.keys(WEIGHTS).filter(key => !taken.includes(key))
        const total = options.reduce((sum, key) => sum + (WEIGHTS[key] ?? 0), 0)
        return options.flatMap(key =>
          tiers(each.rarity, key).map(value => ({
            chance: (chance * (WEIGHTS[key] ?? 0)) / total / tiers(each.rarity, key).length,
            piece: { ...each, substats: [...each.substats, { key, value }] },
          })),
        )
      }
      return each.substats.flatMap((substat, index) =>
        tiers(each.rarity, substat.key).map(value => ({
          chance: chance / 4 / tiers(each.rarity, substat.key).length,
          piece: {
            ...each,
            substats: each.substats.map((other, at) =>
              at === index ? { ...other, value: other.value + value } : other,
            ),
          },
        })),
      )
    })
  }
  return all
}

describe("a piece with substats to come", () => {
  const cases = [
    { name: "two to add", start: piece(8, FOUR.slice(0, 2), { rarity: 4 }), upgrades: 2 },
    {
      name: "one to add, then rolls",
      start: piece(4, FOUR.slice(0, 3), { rarity: 4 }),
      upgrades: 3,
    },
    { name: "three to add", start: piece(0, FOUR.slice(0, 1), { rarity: 3 }), upgrades: 3 },
  ]
  it.each(cases)("is valued over every way it can end: $name", ({ start, upgrades }) => {
    for (const key of ["HuTao", "SangonomiyaKokomi"]) {
      const scorer = scorerOf(key)
      const all = ends(start, upgrades).map(({ chance, piece: end }) => ({
        chance,
        score: scorer.mark(end).score,
      }))
      const average = all.reduce((sum, end) => sum + end.chance * end.score, 0)
      const scores = all.map(end => end.score)
      const value = pieceValue(scorer, start)
      expect(all.reduce((sum, end) => sum + end.chance, 0)).toBeCloseTo(1, 9)
      expect(expectedScore(scorer, start)).toBeCloseTo(average, 6)
      expect(value.score).toBeCloseTo(average, 6)
      expect(value.low).toBeCloseTo(Math.min(...scores), 6)
      expect(value.high).toBeCloseTo(Math.max(...scores), 6)
      const above = all.reduce((sum, end) => sum + (end.score > average ? end.chance : 0), 0)
      expect(chanceAbove(scorer, start, average)).toBeCloseTo(above, 1)
    }
  })
})

describe("chanceAbove", () => {
  it("matches the share of outcomes above a score", () => {
    const scorer = scorerOf("HuTao")
    const artifact = piece(12, FOUR)
    const scores = finished(artifact, 2).map(each => scorer.mark(each).score)
    const middle = pieceValue(scorer, artifact).score
    const share = scores.filter(score => score > middle).length / scores.length
    expect(chanceAbove(scorer, artifact, middle)).toBeCloseTo(share, 1)
    expect(chanceAbove(scorer, artifact, Math.max(...scores) + 0.1)).toBe(0)
    expect(chanceAbove(scorer, artifact, Math.min(...scores) - 0.1)).toBe(1)
  })

  it("compares a finished piece as it is", () => {
    const scorer = scorerOf("HuTao")
    const artifact = piece(20, FOUR)
    const { score } = scorer.mark(artifact)
    expect(chanceAbove(scorer, artifact, score - 1)).toBe(1)
    expect(chanceAbove(scorer, artifact, score)).toBe(0)
  })
})

describe("wearers", () => {
  it("scores what each character wears and skips the Manekins", () => {
    const worn = piece(20, FOUR, { location: "HuTao" })
    const list = wearers({
      characters: [hero("HuTao"), hero("Manekin"), hero("Keqing")],
      weapons: [],
      artifacts: [worn, piece(0, FOUR)],
    })
    expect(list.map(each => each.character.key)).toEqual(["HuTao", "Keqing"])
    expect(list[0]?.worn.flower).toBeCloseTo(list[0]?.scorer.mark(worn).score ?? -1)
    expect(list[1]?.worn).toEqual({})
  })
})
