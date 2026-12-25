// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import type { ReactNode } from "react"
import { GameIcon } from "@/components/GameIcon"
import { tagClass } from "@/components/Tag"
import { Tip } from "@/components/Tip"
import { familyOptions, unknownSlot } from "@/domain/customCharacter"
import { weaponFamilyOptions } from "@/domain/customWeapon"
import { characterData, materialData } from "@/domain/names"
import {
  type Card,
  type CharacterGoal,
  type CustomGoal,
  goalName,
  isWeaponGoal,
  type MaterialTotal,
  splitMora,
  talentOrder,
} from "@/domain/plan"
import {
  compareStages,
  type DomainDay,
  isExp,
  type Line,
  levelOfCap,
  type Stage,
  TALENTS,
  tierOf,
  waitsToLevel,
  withinCaps,
} from "@/domain/planner"
import type { ResinEstimate } from "@/domain/resinEstimate"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { CardFooter } from "./CardFooter"
import { goalFace } from "./FaceGroup"
import { type CardDrag, dimmed, GoalHeader, goalTitleId } from "./GoalHeader"
import { MaterialCell } from "./MaterialCell"
import { RankBadge } from "./RankBadge"
import { type Selection, SelectLayer, selectedLook } from "./Selecting"

const t = text.planner

/** "80★" for ascended and not levelled past the old cap, as on the characters page. */
export function stageLabel(stage: Stage, caps: readonly number[]) {
  return `${stage.level}${waitsToLevel(stage, caps) ? "★" : ""}`
}

/** The level goal as a card shows it: a character past the last cap, at 95 or 100, shows its own. */
export function shownStage({ goal, from, caps }: Pick<Card, "goal" | "from" | "caps">) {
  const past = compareStages(from.stage, withinCaps(from.stage, caps)) > 0
  return past ? from.stage : isWeaponGoal(goal) ? goal.to : goal.to.stage
}

/** The whole of a card's level goal, with the caps and the ascensions left, for hover. */
export function stageTip(card: Card) {
  const { from, caps } = card
  const to = shownStage(card)
  return t.stageTitle(
    levelOfCap(from.stage, caps),
    levelOfCap(to, caps),
    Math.max(0, to.phase - from.stage.phase),
  )
}

/** The key a material sorts by: one not known yet sorts as its slot's released ones do. */
function sortKey(key: string) {
  const unknown = unknownSlot(key)
  if (!unknown) return key
  const families =
    unknown.of === "weapon" ? weaponFamilyOptions(unknown.slot) : familyOptions(unknown.slot)
  return families[0]?.[unknown.tier] ?? key
}

/** By the game's material types, lower tiers first; Mora and EXP last. */
function byKind(a: Line, b: Line) {
  const [keyA, keyB] = [sortKey(a.key), sortKey(b.key)]
  const rank = (key: string) =>
    key === "Mora" ? 1e4 : isExp(key) ? 1e4 + 1 : (materialData(key).typeOrder ?? 999)
  return rank(keyA) - rank(keyB) || tierOf(keyA) - tierOf(keyB) || keyA.localeCompare(keyB)
}

function listed(line: Line | undefined) {
  return line ? [line] : []
}

/** The Mora cell's note: whose passive halved the ascensions, while any are left to do. */
export function moraNote(card: Card) {
  const { goal, from, moraDiscount } = card
  const to = isWeaponGoal(goal) ? goal.to : goal.to.stage
  if (!moraDiscount || to.phase <= from.stage.phase) return undefined
  return t.moraHalved(characterData(moraDiscount).name)
}

type Props = {
  card: Card
  resin?: ResinEstimate
  /** Outlined a moment, as the upgrade panel jumped to it. */
  flash?: boolean
  /** Every card's materials, for who else needs each. */
  totals: ReadonlyMap<string, MaterialTotal>
  day: DomainDay
  drag?: CardDrag
  /** Given while goals are being selected, when a click anywhere picks the card. */
  selection?: Selection
  /** Takes the card's element, which slides as the list changes. */
  slideRef?: (el: HTMLElement | null) => void
  onEdit: () => void
  onReplace: () => void
}

/**
 * A goal: what it is, where it stands against the goal, and what it takes
 * from the bag; switched off, it fades and takes nothing. It is dragged by
 * any part but its controls; the row of goals, which opens the editor on a
 * click, counts as a part.
 */
export function GoalCard(props: Props) {
  const { card, resin, flash, totals, day, drag, selection, slideRef, onEdit, onReplace } = props
  const { goal, from, caps, lines, stageKeys, off } = card
  const toStage = shownStage(card)
  const halvedBy = moraNote(card)
  const sorted = lines.toSorted(byKind)
  const rest = sorted.filter(l => l.key !== "Mora")
  const mora = splitMora(card)
  // EXP only ever raises the level; Mora goes where it is spent.
  const rows: [string, Line[]][] = [
    [
      t.rows.ascension,
      [...rest.filter(l => stageKeys.has(l.key) || isExp(l.key)), ...listed(mora.ascension)],
    ],
    [
      t.rows.talents,
      [...rest.filter(l => !stageKeys.has(l.key) && !isExp(l.key)), ...listed(mora.talents)],
    ],
  ]
  return (
    <article
      {...drag?.item}
      ref={slideRef}
      data-goal={goal.id}
      data-flash={flash || undefined}
      // Focused by the upgrade panel's jump, so the keyboard carries on from the card.
      tabIndex={-1}
      aria-labelledby={goalTitleId(goal.id)}
      className={cn(
        "glass group relative flex flex-col gap-3 rounded-[16px] border border-border bg-surface px-4 py-4 outline-none",
        selectedLook(selection),
      )}
    >
      <div inert={selection !== undefined} className="contents">
        <GoalHeader
          card={card}
          drag={drag}
          selection={selection}
          onEdit={onEdit}
          onReplace={onReplace}
        />
        <div className={cn("flex items-center gap-3", dimmed(off))}>
          <Avatar card={card} />
          <button
            type="button"
            data-drag-handle
            onClick={onEdit}
            className="flex min-w-0 flex-1 cursor-pointer items-stretch gap-3 rounded-[12px] px-1 py-0.5 text-left transition-colors duration-150 hover:bg-default/40 motion-reduce:transition-none"
          >
            <Target
              label={t.level}
              tip={stageTip(card)}
              from={stageLabel(from.stage, caps)}
              to={stageLabel(toStage, caps)}
              state={targetState(compareStages(from.stage, toStage))}
            />
            {isWeaponGoal(goal) && goal.expBoost && (
              <Tip data-rise content={t.expBoostTip} className={cn(tagClass(), "self-center")}>
                {t.expBoostTag}
              </Tip>
            )}
            {!isWeaponGoal(goal) && (
              <>
                <span aria-hidden className="w-px self-stretch bg-border" />
                {TALENTS.map(talent => {
                  const order = rankedOrder(goal)
                  const now = from.talents[talent]
                  const aim = goal.to.talents[talent]
                  return (
                    <Target
                      key={talent}
                      label={
                        <>
                          {order.includes(talent) && <RankBadge rank={order.indexOf(talent)} />}
                          {t.talents[talent]}
                        </>
                      }
                      tip={t.talentTitle(t.talents[talent], now, aim)}
                      from={String(now)}
                      to={String(aim)}
                      state={aim === 0 ? "off" : targetState(now - aim)}
                    />
                  )
                })}
              </>
            )}
          </button>
        </div>
        {rows.map(([label, list]) =>
          list.length === 0 ? null : (
            <div key={label} data-rise className="flex items-start gap-2">
              <span className="w-8 flex-none whitespace-nowrap pt-4 pl-[2.5px] text-[12px] text-muted">
                {label}
              </span>
              <ul className="flex flex-wrap gap-x-1 gap-y-2">
                {list.map(line => (
                  <MaterialCell
                    key={line.key}
                    line={line}
                    goals={totals.get(line.key)?.goals ?? []}
                    note={line === mora.ascension ? halvedBy : undefined}
                  />
                ))}
              </ul>
            </div>
          ),
        )}
        <CardFooter card={card} day={day} resin={resin} />
      </div>
      {selection && <SelectLayer name={goalName(goal)} selection={selection} />}
    </article>
  )
}

type TargetState = "done" | "todo" | "off"

function targetState(compared: number): TargetState {
  return compared >= 0 ? "done" : "todo"
}

type TargetProps = { label: ReactNode; tip: string; from: string; to: string; state: TargetState }

/** One goal: "now → goal", the goal alone in green when reached. */
function Target({ label, tip, from, to, state }: TargetProps) {
  return (
    <Tip content={tip} className="flex min-w-0 flex-col gap-0.5">
      <span className="flex items-center gap-1 whitespace-nowrap text-[11px] text-muted">
        {label}
      </span>
      <span className="tabular whitespace-nowrap text-[16px] leading-tight">
        {state === "done" ? (
          <span className="font-semibold text-(--ok)">{to}</span>
        ) : state === "off" ? (
          <span className="text-muted">{from}</span>
        ) : (
          <>
            <span className="text-muted">{from}</span>
            <span className="px-1 text-[13px] text-muted">→</span>
            <span className="font-semibold">{to}</span>
          </>
        )}
      </span>
    </Tip>
  )
}

/** The talent order the rank marks follow; none for a custom character till the player sets one. */
export function rankedOrder(goal: CharacterGoal | CustomGoal) {
  return goal.kind === "custom" && !goal.order ? [] : talentOrder(goal)
}

function Avatar({ card }: { card: Card }) {
  const face = goalFace(card.goal)
  return (
    <GameIcon
      icon={face.icon}
      label={face.label}
      placeholder={face.placeholder}
      className={cn("size-14 rounded-[16px] text-[20px]", face.tone)}
    />
  )
}
