// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { CardHeader } from "@/components/CardHeader"
import { EmptyLine } from "@/components/EmptyState"
import { GameIcon } from "@/components/GameIcon"
import { gradeTone } from "@/components/gradeTone"
import { Panel } from "@/components/Panel"
import { iconTone } from "@/components/RarityChip"
import { SetEffectTooltip } from "@/components/SetEffectTooltip"
import type { ArtifactMarks } from "@/domain/artifactMark"
import { formatStat, mainStatValue } from "@/domain/builds"
import type { Artifact } from "@/domain/good"
import { artifactIcon, lookup, statName } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { SetChips } from "./ArtifactsCard"
import { bySlot } from "./artifacts"

const t = text.characterDetail

type Props = { artifacts: Artifact[]; marks: ArtifactMarks | undefined }

/** The overview's artifacts: each piece's main stat, score and substats; the rolls are left to the artifacts tab. */
export function ArtifactsSummary({ artifacts, marks }: Props) {
  const pieces = bySlot(artifacts)
  return (
    <Panel aria-label={t.artifacts} className="gap-1 px-4 py-4">
      <CardHeader
        title={t.artifacts}
        lead={
          marks &&
          pieces.length > 0 && (
            <span className="flex items-baseline gap-1.5 text-[13px]">
              <span className="text-muted">{t.mark}</span>
              <Score score={marks.total} grade={marks.grade} />
            </span>
          )
        }
      >
        <SetChips pieces={pieces} />
      </CardHeader>
      {pieces.length === 0 && <EmptyLine className="px-0">{text.characters.noArtifacts}</EmptyLine>}
      <div className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto_auto_auto]">
        {pieces.map(piece => {
          const { setKey, slotKey, mainStatKey, rarity, level } = piece
          const value = mainStatValue(rarity, mainStatKey, level)
          const mark = marks?.pieces.find(mark => mark.slotKey === slotKey)
          return (
            <div
              key={slotKey}
              className="col-span-full grid grid-cols-subgrid items-center gap-x-3 gap-y-1 border-(--separator) border-t py-2 text-[13px]"
            >
              <SetEffectTooltip
                setKey={setKey}
                equipped={pieces.filter(p => p.setKey === setKey).length}
                className="row-span-2"
              >
                <GameIcon
                  icon={artifactIcon(setKey, slotKey)}
                  label={lookup("artifactSets", setKey).name}
                  className={cn("size-11 rounded-[8px] text-[16px]", iconTone(rarity))}
                />
              </SetEffectTooltip>
              <span className="mr-2 text-[12px] text-muted">{text.game.slots[slotKey]}</span>
              <span className="truncate">{statName(mainStatKey)}</span>
              <span className="tabular text-right font-semibold">
                {value === undefined ? text.number.missing : formatStat(mainStatKey, value)}
              </span>
              <span className="tabular ml-1.5 text-right text-[12px] text-muted">
                {t.artifactLevel(level)}
              </span>
              {mark && (
                <span className="ml-3 flex items-baseline justify-end gap-1.5 text-[16px]">
                  <Score score={mark.score} grade={mark.grade} />
                </span>
              )}
              <div className="col-[2/4] grid grid-cols-2 gap-x-4 gap-y-0.5 text-[12px]">
                {piece.substats.map(({ key, value }, index) => (
                  <span
                    key={key}
                    className={cn(
                      "flex gap-1.5 leading-5",
                      mark?.substats[index]?.points === 0 && "opacity-60",
                    )}
                  >
                    <span className="truncate text-muted">{statName(key)}</span>
                    <span className="tabular">{formatStat(key, value)}</span>
                  </span>
                ))}
                {piece.unactivatedSubstats.map(({ key, value }) => (
                  <span key={`pending-${key}`} className="flex gap-1.5 text-muted leading-5">
                    <span className="truncate">{`${statName(key)}${t.pending}`}</span>
                    <span className="tabular">{formatStat(key, value)}</span>
                  </span>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </Panel>
  )
}

function Score({ score, grade }: { score: number; grade: string }) {
  return (
    <>
      <span className="tabular font-semibold">{score.toFixed(1)}</span>
      <span className={cn("w-9 font-semibold", gradeTone(grade))}>{grade}</span>
    </>
  )
}
