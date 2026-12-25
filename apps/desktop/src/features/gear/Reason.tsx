// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import {
  ArrowRight,
  Bookmark,
  Check,
  FlaskConical,
  Lock,
  LockOpen,
  Star,
  Trash2,
} from "lucide-react"
import type { ReactNode } from "react"
import { gradeTone } from "@/components/gradeTone"
import { Tag } from "@/components/Tag"
import { Tip } from "@/components/Tip"
import type { Reason } from "@/domain/gearTidy"
import { characterData, lookup } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { ChanceRing } from "./ChanceRing"
import { Face } from "./Face"
import type { TidyRow } from "./useTidy"
import { chanceText } from "./values"

const t = text.gear.tidy
/** The characters a piece is suggested for that are drawn; the rest are counted. */
const DRAWN = 3
const FACE = "size-5 text-[9px]"

const nameOf = (key: string) => characterData(key).name

/** Why a piece is kept or not, in a sentence. */
export function reasonText(reason: Reason, grade: string) {
  switch (reason.kind) {
    case "kept":
      return text.gear.marks.kept
    case "dropped":
      return text.gear.marks.dropped
    case "worn":
      return t.worn(lookup("characters", reason.by).name)
    case "star":
      return t.star
    case "elixir":
      return text.artifacts.elixir
    case "used":
      return t.used(reason.by.map(nameOf))
    case "seed":
      return reason.together
        ? t.seedTogether(nameOf(reason.by))
        : t.seed(nameOf(reason.by), chanceText(reason.chance))
    case "grade":
      return t.grade(reason.grade, reason.by && nameOf(reason.by))
    case "reach":
      return t.reach(grade, chanceText(reason.chance), reason.by && nameOf(reason.by))
  }
}

/** The same drawn: a mark, a face or a chance. */
function drawn({ reason, keep }: Pick<TidyRow, "reason" | "keep">, grade: string): ReactNode {
  switch (reason.kind) {
    case "kept":
      return (
        <Tag tone="ok" className="gap-1">
          <Bookmark size={12} />
          {text.gear.marks.keep}
        </Tag>
      )
    case "dropped":
      return (
        <Tag tone="warn" className="gap-1">
          <Trash2 size={12} />
          {text.gear.marks.drop}
        </Tag>
      )
    case "worn":
      return <Face characterKey={reason.by} className={cn(FACE, "outline-2 outline-accent")} />
    case "star":
      return <Star size={14} fill="currentColor" className="text-(--gold-fg)" />
    case "elixir":
      return <FlaskConical size={14} className="text-(--gold-fg)" />
    case "used":
      return (
        <>
          <Check size={14} className="text-(--ok)" />
          {reason.by.slice(0, DRAWN).map(key => (
            <Face key={key} characterKey={key} className={FACE} />
          ))}
          {reason.by.length > DRAWN && (
            <span className="tabular text-muted">+{reason.by.length - DRAWN}</span>
          )}
        </>
      )
    case "seed":
      return (
        <>
          <Face characterKey={reason.by} className={FACE} />
          {reason.together ? (
            <Tag tone="accent">{text.gear.seeds.together}</Tag>
          ) : (
            <Chance chance={reason.chance} />
          )}
        </>
      )
    case "grade":
      return <Grade grade={reason.grade} />
    case "reach":
      return (
        <>
          <Grade grade={grade} />
          <Chance chance={reason.chance} isLow={!keep} />
        </>
      )
  }
}

const Grade = ({ grade }: { grade: string }) => (
  <span className={cn("font-semibold", gradeTone(grade))}>{grade}</span>
)

function Chance({ chance, isLow = false }: { chance: number; isLow?: boolean }) {
  return (
    <>
      <ChanceRing isSmall chance={chance} isLow={isLow} />
      <span className={cn("tabular", isLow && "text-muted")}>{chanceText(chance)}</span>
    </>
  )
}

type Props = Pick<TidyRow, "reason" | "keep"> & {
  /** The grade kept from. */
  grade: string
}

/** Why a piece is kept or not: drawn, with the sentence under the pointer. */
export function ReasonMark({ grade, ...judged }: Props) {
  const says = reasonText(judged.reason, grade)
  return (
    <Tip content={says} className="flex h-5 min-w-0 items-center gap-1.5 text-[12px]">
      <span className="sr-only">{says}</span>
      <span aria-hidden className="contents">
        {drawn(judged, grade)}
      </span>
    </Tip>
  )
}

/** The lock as it is, and as it is suggested to be where that differs. */
export function LockState({ isLocked, change }: { isLocked: boolean; change: TidyRow["change"] }) {
  const says = change
    ? t.groups[change]
    : isLocked
      ? text.gear.seeds.locked
      : text.gear.seeds.unlocked
  const [Now, Next] = isLocked ? [Lock, LockOpen] : [LockOpen, Lock]
  return (
    <Tip
      content={says}
      className={cn(
        "flex flex-none items-center gap-0.5",
        change ? "text-(--accent-text)" : "text-muted",
      )}
    >
      <span className="sr-only">{says}</span>
      <Now aria-hidden size={14} />
      {change && (
        <>
          <ArrowRight aria-hidden size={12} />
          <Next aria-hidden size={14} />
        </>
      )}
    </Tip>
  )
}
