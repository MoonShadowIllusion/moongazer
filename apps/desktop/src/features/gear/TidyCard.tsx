// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { ArtifactScore } from "@/components/ArtifactScore"
import { ArtifactSubstats } from "@/components/ArtifactSubstats"
import { CARD_CLICK } from "@/components/Panel"
import { ScoreBullet } from "@/components/ScoreBullet"
import { Tip } from "@/components/Tip"
import { pieceValue } from "@/domain/artifactValue"
import type { PieceId } from "@/domain/gearTidy"
import type { Artifact } from "@/domain/good"
import { statShort } from "@/domain/names"
import { lang, text } from "@/i18n"
import { cn } from "@/lib/cn"
import { PieceIcon } from "./Face"
import { LevelPips } from "./LevelPips"
import { PieceTools } from "./PieceTools"
import { LockState, ReasonMark } from "./Reason"
import type { TidyRow } from "./useTidy"

/** The full names in English would leave no room for the main stat. */
const SLOT_NAMES = lang === "en" ? text.game.slotsShort : text.game.slots

type Props = {
  row: TidyRow
  /** The account's. */
  artifacts: readonly Artifact[]
  /** The grade kept from. */
  grade: string
  selected: boolean
  onSelect: (id: PieceId) => void
}

/** One artifact with its value, why it is kept or not, and what to change about its lock. */
export function TidyCard({ row, artifacts, grade, selected, onSelect }: Props) {
  const { id, ranked, artifact, mark, change } = row
  const { setName, upgrades } = ranked.row
  const { slotKey, mainStatKey } = artifact
  const { best } = ranked
  // Faded inside the glass: a panel that is itself see-through loses its blur.
  const fade = mark === "drop" && "opacity-50"
  return (
    <PieceTools artifact={artifact} artifacts={artifacts} mark={mark}>
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(id)}
        // Cards out of view skip layout and paint, as the artifact list's.
        className={cn(
          "glass flex w-full min-w-0 flex-col gap-2 rounded-[16px] border border-border bg-surface p-3 [contain-intrinsic-size:auto_150px] [content-visibility:auto]",
          CARD_CLICK,
          selected && "border-accent hover:border-accent",
        )}
      >
        <span className={cn("flex w-full items-center gap-3", fade)}>
          <PieceIcon artifact={artifact} className="size-11 text-[16px]" />
          <span className="flex min-w-0 flex-1 flex-col">
            <Tip
              whenCut
              content={setName}
              className="truncate font-semibold text-[14px] leading-[1.4]"
            >
              {setName}
            </Tip>
            <span className="flex min-w-0 items-center gap-1.5 text-[12px] text-muted">
              <span className="truncate">
                {SLOT_NAMES[slotKey]} · {statShort(mainStatKey)}
              </span>
              <LevelPips artifact={artifact} />
            </span>
          </span>
          {best && (
            <span className="flex flex-none flex-col items-end gap-1">
              <ArtifactScore score={ranked.value} className="text-[16px]" />
              {upgrades > 0 && (
                <ScoreBullet
                  score={ranked.value}
                  range={pieceValue(best.wearer.scorer, artifact)}
                  className="h-1 w-16"
                />
              )}
            </span>
          )}
        </span>
        <span className={cn("w-full", fade)}>
          <ArtifactSubstats artifact={artifact} short />
        </span>
        <span className="flex w-full items-center justify-between gap-2 border-(--separator) border-t pt-2">
          <ReasonMark {...row} grade={grade} />
          <LockState isLocked={artifact.lock} change={change} />
        </span>
      </button>
    </PieceTools>
  )
}
