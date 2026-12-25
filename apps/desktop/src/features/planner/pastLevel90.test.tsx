// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import type { Account } from "@/domain/account"
import { type Card, type CharacterGoal, EMPTY_PLAN, materialTotals, planCards } from "@/domain/plan"
import type { Need } from "@/domain/planner"
import { plannerBag } from "@/domain/planner"
import { parsePlan } from "@/domain/savedPlan"
import { characterOptions, NO_FILTERS, shownOptions } from "./addOptions"
import { CompactCard } from "./CompactCard"
import { GoalCard, stageTip } from "./GoalCard"

const noop = () => undefined
const TOP = { level: 90, phase: 6 }
const NINES = { auto: 9, skill: 9, burst: 9 }

/** A character raised past 90 with Masterless Stellar Jade: its ascensions stay at 6. */
function account(level: number, talent = { auto: 6, skill: 6, burst: 6 }): Account {
  return {
    characters: [{ key: "HuTao", level, ascension: 6, constellation: 0, talent }],
    weapons: [],
    artifacts: [],
    materials: new Map(),
    characterInfo: new Map(),
  }
}

function option(owner: Account) {
  return characterOptions(owner, EMPTY_PLAN).find(o => o.id === "HuTao")
}

function added(owner: Account): CharacterGoal {
  const goal = option(owner)?.goal()
  if (goal?.kind !== "character") throw new Error("no character goal")
  return { ...goal, id: "g" }
}

function cardOf(owner: Account, goal: CharacterGoal, bag: Need = new Map()): Card {
  const [card] = planCards({ goals: [goal], focus: "ready" }, owner, plannerBag(bag))
  if (!card) throw new Error("no card")
  return card
}

describe.each([95, 100])("a character at level %i", level => {
  const owner = account(level)

  it("counts as maxed in the picker, which shows its level", () => {
    const found = option(owner)
    expect(found).toMatchObject({ maxed: true, note: `Lv.${level}`, level })
    expect(shownOptions(found ? [found] : [], "", { ...NO_FILTERS, unmaxed: true })).toEqual([])
  })

  it("gets the level goal 90, and talent goals as at any level", () => {
    const goal = added(owner)
    expect(goal.to.stage).toEqual(TOP)
    // Hu Tao ranks her skill and auto first: 9 and 9; the burst's default 6 is where it is.
    expect(goal.to.talents).toEqual({ auto: 9, skill: 9, burst: 0 })
  })

  it("stays in the plan once saved and read back", () => {
    const saved = JSON.parse(JSON.stringify({ goals: [added(owner)] }))
    expect(parsePlan(saved).goals).toEqual([{ ...added(owner), order: undefined }])
  })

  it("reads a goal saved at its level back as the level goal 90", () => {
    const goal = { ...added(owner), to: { stage: { level, phase: 6 }, talents: NINES } }
    const [read] = parsePlan({ goals: [goal] }).goals
    expect(read?.kind === "character" && read.to).toEqual({ stage: TOP, talents: NINES })
  })

  it("plans its talents alone, and is done only when they are reached", () => {
    const card = cardOf(owner, added(owner))
    expect(card.done).toBe(false)
    expect(card.need.size).toBeGreaterThan(0)
    expect(card.stageKeys.size).toBe(0)
    expect(card.stageMora).toBe(0)
    const rich = cardOf(owner, added(owner), card.need)
    expect(rich.steps.length).toBeGreaterThan(0)
    expect(rich.steps.every(step => step.kind === "talent")).toBe(true)
    const maxed = account(level, NINES)
    expect(cardOf(maxed, { ...added(owner), to: { stage: TOP, talents: NINES } })).toMatchObject({
      done: true,
      steps: [],
    })
  })

  it("shows the level it is at in place of the goal's 90", () => {
    const card = cardOf(owner, added(owner))
    expect(stageTip(card)).toContain(`${level}/${level}`)
    expect(stageTip(card)).not.toMatch(/NaN|undefined|\/90/)
    const full = renderToStaticMarkup(
      <GoalCard
        card={card}
        totals={materialTotals([card])}
        day={{ weekday: 0 }}
        onEdit={noop}
        onReplace={noop}
      />,
    )
    const compact = renderToStaticMarkup(<CompactCard card={card} onEdit={noop} />)
    for (const html of [full, compact]) {
      expect(html).toContain(`>${level}<`)
      expect(html).not.toContain(">90<")
      expect(html).not.toContain("NaN")
    }
  })
})

it("shows the goal of a character within the caps that is past it, as before", () => {
  const owner = account(90)
  const goal: CharacterGoal = {
    ...added(owner),
    to: { stage: { level: 80, phase: 6 }, talents: NINES },
  }
  const card = cardOf(owner, goal)
  expect(stageTip(card)).toContain("90/90 → 80/90")
  expect(renderToStaticMarkup(<CompactCard card={card} onEdit={noop} />)).toContain(">80★<")
})
