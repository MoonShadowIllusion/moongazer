// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { ArrowRight, CircleHelp } from "lucide-react"
import type { ReactNode } from "react"
import { Tag, tagClass } from "@/components/Tag"
import { Tip } from "@/components/Tip"
import { formatStat, wielderKey } from "@/domain/builds"
import type { Artifact, SlotKey } from "@/domain/good"
import { characterData, statShort } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { PieceIcon } from "./Face"
import { setName } from "./names"

const t = text.gear.pieces

/** A piece in two lines: its main stat, level and set, then its substats. */
export function PieceBrief({ artifact, children }: { artifact: Artifact; children?: ReactNode }) {
  const { setKey, mainStatKey, level, substats, unactivatedSubstats } = artifact
  const name = setName(setKey)
  return (
    <span className="flex min-w-0 items-center gap-2">
      <PieceIcon artifact={artifact} className="size-9 rounded-[8px] text-[12px]" />
      <span className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-baseline gap-1.5 text-[13px]">
          <span className="flex-none font-semibold">{statShort(mainStatKey)}</span>
          <span className="tabular flex-none">{text.artifacts.level(level)}</span>
          <Tip whenCut content={name} className="min-w-0 truncate text-muted">
            {name}
          </Tip>
        </span>
        <span className="tabular flex flex-wrap gap-x-2 text-[12px] text-muted">
          {substats.map(({ key, value }) => (
            <span key={key} className="whitespace-nowrap">
              {statShort(key, true)} {formatStat(key, value)}
            </span>
          ))}
          {unactivatedSubstats.map(({ key, value }) => (
            <span key={`pending-${key}`} className="whitespace-nowrap opacity-60">
              {statShort(key, true)}
              {text.artifacts.pending} {formatStat(key, value)}
            </span>
          ))}
        </span>
        {children}
      </span>
    </span>
  )
}

/** Whose piece it is, when another character wears it. */
export function WornBy({ artifact, characterKey }: { artifact: Artifact; characterKey: string }) {
  const { location } = artifact
  if (!location || location === wielderKey(characterKey)) return null
  return <Tag tone="warn">{t.worn(characterData(location).name)}</Tag>
}

/** That the goblet stays since the number cannot tell its worth. */
export function Unrated() {
  return (
    <Tip content={t.unratedTip} className={cn(tagClass({ outline: true }), "gap-1")}>
      <CircleHelp aria-hidden size={12} />
      {t.unrated}
    </Tip>
  )
}

type Props = {
  slot: SlotKey
  characterKey: string
  old?: Artifact
  /** The piece to be worn; the same as the old one when it stays. */
  next?: Artifact
  /** At the end of the row: what the change does. */
  children: ReactNode
  /** Under each piece: whom it goes to. */
  note?: ReactNode
  nextNote?: ReactNode
}

/** A slot's piece and the one to take its place; one that stays is there only once. */
export function SlotRow({ slot, characterKey, old, next, children, note, nextNote }: Props) {
  const stays = old === next
  return (
    <span className="grid w-full grid-cols-[minmax(0,1fr)_16px_minmax(0,1fr)_auto] items-center gap-2 py-2">
      <span className={cn("min-w-0", stays ? "col-span-3" : "opacity-75")}>
        {old ? (
          <PieceBrief artifact={old}>{note}</PieceBrief>
        ) : (
          <span className="text-[13px] text-muted">{t.empty(text.game.slots[slot])}</span>
        )}
      </span>
      {!stays && (
        <>
          <ArrowRight aria-hidden className="size-4 text-muted" />
          {next ? (
            <PieceBrief artifact={next}>
              <span className="flex">
                <WornBy artifact={next} characterKey={characterKey} />
              </span>
              {nextNote}
            </PieceBrief>
          ) : (
            <span className="text-[13px] text-muted">{text.gear.team.slotEmpty}</span>
          )}
        </>
      )}
      <span className="flex min-w-14 flex-col items-end text-[13px]">{children}</span>
    </span>
  )
}
