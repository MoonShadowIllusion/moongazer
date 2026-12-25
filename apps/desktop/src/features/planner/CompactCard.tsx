// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { GameIcon } from "@/components/GameIcon"
import { Tip } from "@/components/Tip"
import { type Card, goalName, isWeaponGoal } from "@/domain/plan"
import { compareStages, TALENTS } from "@/domain/planner"
import type { ResinEstimate } from "@/domain/resinEstimate"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { cardStatus, resinNote } from "./CardFooter"
import { goalFace } from "./FaceGroup"
import { shownStage, stageLabel, stageTip } from "./GoalCard"
import { type CardDrag, CardGrip, dimmed, EditGoal, goalTitleId } from "./GoalHeader"
import { Wielder } from "./GoalPicker"
import { ResinAmount } from "./ResinAmount"
import { type Selection, SelectLayer, selectedLook } from "./Selecting"

const t = text.planner

type Props = {
  card: Card
  resin?: ResinEstimate
  /** Outlined a moment, as the upgrade panel jumped to it. */
  flash?: boolean
  drag?: CardDrag
  selection?: Selection
  /** Takes the card's element, which slides as the list changes. */
  slideRef?: (el: HTMLElement | null) => void
  /** Inside a panel: a box in its glass, without glass of its own. */
  inset?: boolean
  onEdit: () => void
}

/**
 * A goal in a few lines, without its materials, so that many fit the window:
 * its icon, name, levels now and aimed at, and status. It is dragged by any
 * part but its controls.
 */
export function CompactCard(props: Props) {
  const { card, resin, flash, drag, selection, slideRef, inset, onEdit } = props
  const { goal, from, caps, off, wielder } = card
  const name = goalName(goal)
  const face = goalFace(goal)
  const status = cardStatus(card, t.compactStatus)
  const note = resinNote(resin)
  const to = shownStage(card)
  const talents = isWeaponGoal(goal) ? undefined : goal.to.talents
  return (
    <article
      {...drag?.item}
      ref={slideRef}
      data-goal={goal.id}
      data-flash={flash || undefined}
      data-rise={inset || undefined}
      // Focused by the upgrade panel's jump, so the keyboard carries on from the card.
      tabIndex={-1}
      aria-labelledby={goalTitleId(goal.id)}
      className={cn(
        "group relative border border-border px-3 py-2 outline-none",
        inset
          ? "glass-inset rounded-[12px] bg-surface-secondary"
          : "glass rounded-[16px] bg-surface",
        selectedLook(selection),
      )}
    >
      <div inert={selection !== undefined} className="flex items-center gap-2">
        <CardGrip name={name} drag={drag} selection={selection} />
        <span className={cn("relative flex-none", dimmed(off))}>
          <GameIcon
            icon={face.icon}
            label={face.label}
            placeholder={face.placeholder}
            className={cn("size-11 rounded-[12px] text-[16px]", face.tone)}
          />
          {wielder && <Wielder wielder={wielder} className="size-5" />}
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center gap-1">
            <h3
              id={goalTitleId(goal.id)}
              className={cn("min-w-0 flex-1 truncate font-semibold text-[13px]", dimmed(off))}
            >
              {name}
            </h3>
            <EditGoal
              goal={goal}
              onEdit={onEdit}
              className={cn("btn-s -mr-1", selection && "invisible")}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[12px] leading-4">
            <Tip content={stageTip(card)} className={dimmed(off)}>
              <Progress
                from={stageLabel(from.stage, caps)}
                to={stageLabel(to, caps)}
                done={compareStages(from.stage, to) >= 0}
              />
            </Tip>
            {status && (
              <Tip
                content={
                  resin &&
                  note && (
                    <>
                      <ResinAmount amount={resin.resin} />
                      {note.tip}
                    </>
                  )
                }
                className={cn("truncate font-semibold", status.tone)}
              >
                {status.label}
              </Tip>
            )}
          </div>
          {talents && (
            <Tip
              content={TALENTS.map(talent => (
                <span key={talent}>
                  {t.talentTitle(t.talents[talent], from.talents[talent], talents[talent])}
                </span>
              ))}
              className={cn("text-[12px] leading-4", dimmed(off))}
            >
              <Progress
                from={TALENTS.map(talent => from.talents[talent]).join("/")}
                // A talent not in the goal stays where it is.
                to={TALENTS.map(talent => Math.max(talents[talent], from.talents[talent])).join(
                  "/",
                )}
                done={TALENTS.every(talent => from.talents[talent] >= talents[talent])}
              />
            </Tip>
          )}
        </div>
      </div>
      {selection && <SelectLayer name={name} selection={selection} />}
    </article>
  )
}

/** "now → goal", what is reached alone and in green. */
function Progress({ from, to, done }: { from: string; to: string; done: boolean }) {
  if (done) return <span className="tabular whitespace-nowrap text-(--ok)">{to}</span>
  return (
    <span className="tabular whitespace-nowrap">
      <span className="text-muted">{from} → </span>
      <span className="font-semibold">{to}</span>
    </span>
  )
}
