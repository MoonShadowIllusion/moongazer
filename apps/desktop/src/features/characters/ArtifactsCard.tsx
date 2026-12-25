// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Lock, Star } from "lucide-react"
import { CardHeader } from "@/components/CardHeader"
import { EmptyLine } from "@/components/EmptyState"
import { GameIcon } from "@/components/GameIcon"
import { gradeTone } from "@/components/gradeTone"
import { Panel } from "@/components/Panel"
import { PieceMenu } from "@/components/PieceMenu"
import { iconTone } from "@/components/RarityChip"
import { SetEffectTooltip } from "@/components/SetEffectTooltip"
import { Tip } from "@/components/Tip"
import type { ArtifactMarks, PieceMark, SubstatMark } from "@/domain/artifactMark"
import type { Cause } from "@/domain/artifactMarkCharacters"
import { formatStat, mainStatValue } from "@/domain/builds"
import type { Artifact, Substat } from "@/domain/good"
import { artifactIcon, lookup, statName } from "@/domain/names"
import { type Roll, rollHistory } from "@/domain/rolls"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { bySlot, setCounts } from "./artifacts"

const t = text.characterDetail

function setName(setKey: string) {
  return lookup("artifactSets", setKey).name
}

type Props = {
  artifacts: Artifact[]
  marks: ArtifactMarks | undefined
}

/** The character's artifacts with their main and sub stats and scores; the total takes the cell after them. */
export function ArtifactsCard({ artifacts, marks }: Props) {
  const pieces = bySlot(artifacts)
  return (
    <Panel aria-label={t.artifacts} className="px-4 py-4">
      <CardHeader title={t.artifacts}>
        <SetChips pieces={pieces} />
      </CardHeader>
      {pieces.length > 0 ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-2">
          {pieces.map(piece => (
            <Piece
              key={piece.slotKey}
              artifact={piece}
              equipped={pieces.filter(p => p.setKey === piece.setKey).length}
              mark={marks?.pieces.find(mark => mark.slotKey === piece.slotKey)}
            />
          ))}
          {marks && <TotalTile marks={marks} />}
        </div>
      ) : (
        <EmptyLine className="px-0">{text.characters.noArtifacts}</EmptyLine>
      )}
    </Panel>
  )
}

/** The sets worn and how many pieces of each, with their effects on hover. */
export function SetChips({ pieces }: { pieces: Artifact[] }) {
  return setCounts(pieces).map(({ setKey, count }) => (
    <SetEffectTooltip
      key={setKey}
      setKey={setKey}
      equipped={count}
      className="gap-1 rounded-[6px] border border-border px-2 py-0.5 text-[12px]"
    >
      {setName(setKey)}
      <span className="tabular text-muted">{t.pieces(count)}</span>
    </SetEffectTooltip>
  ))
}

function causeName(cause: Cause) {
  if (typeof cause === "string") return t.markCauses[cause]
  if ("stat" in cause) return statName(cause.stat)
  return "set" in cause ? setName(cause.set) : lookup("weapons", cause.weapon).name
}

function TotalTile({ marks }: { marks: ArtifactMarks }) {
  const { applied, generic, custom } = marks.rules
  return (
    <div className="flex flex-col justify-center gap-2 rounded-[12px] border border-border px-4 py-3">
      <span className="text-[13px] text-muted">{t.markTitle}</span>
      <span className="flex items-baseline gap-2 font-semibold text-[20px] leading-none">
        <span className="tabular">{marks.total.toFixed(1)}</span>
        <span className={gradeTone(marks.grade)}>{marks.grade}</span>
      </span>
      <span className="text-[12px] text-muted">{t.markAverage((marks.total / 5).toFixed(1))}</span>
      {generic && <span className="text-[12px] text-(--warn)">{t.markGeneric}</span>}
      {custom && <span className="text-[12px] text-accent">{t.customWeights}</span>}
      {applied.length > 0 && (
        <span className="text-[12px]">{t.markApplied(applied.map(causeName))}</span>
      )}
    </div>
  )
}

type PieceProps = { artifact: Artifact; equipped: number; mark: PieceMark | undefined }

/**
 * One piece; `equipped` is how many of the character's pieces are of its set.
 * The set's name is left to the icon's tip.
 */
function Piece({ artifact, equipped, mark }: PieceProps) {
  const { setKey, slotKey, mainStatKey, level } = artifact
  const value = mainStatValue(artifact.rarity, mainStatKey, level)
  const history = rollHistory(artifact)
  return (
    <PieceMenu
      artifact={artifact}
      className="glass-inset flex flex-col gap-2 rounded-[12px] bg-surface-secondary px-3 py-2"
    >
      <div className="flex items-center gap-2">
        <SetEffectTooltip setKey={setKey} equipped={equipped}>
          <GameIcon
            icon={artifactIcon(setKey, slotKey)}
            label={setName(setKey)}
            className={cn("size-8.5 rounded-[8px] text-[14px]", iconTone(artifact.rarity))}
          />
        </SetEffectTooltip>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold text-[13px]">{statName(mainStatKey)}</div>
          <div className="truncate text-[11px] text-muted">{text.game.slots[slotKey]}</div>
        </div>
        <div className="flex flex-none flex-col items-end">
          <span className="tabular font-semibold text-[16px]">
            {value === undefined ? text.number.missing : formatStat(mainStatKey, value)}
          </span>
          <span className="flex items-center gap-1 text-[11px] text-muted">
            {artifact.astralMark && (
              <Tip content={t.astralMark} className="flex text-(--gold-fg)">
                <Star
                  role="img"
                  aria-label={t.astralMark}
                  fill="currentColor"
                  className="size-[13px]"
                />
              </Tip>
            )}
            {artifact.lock && (
              <Tip content={t.locked} className="flex">
                <Lock role="img" aria-label={t.locked} className="size-[13px]" />
              </Tip>
            )}
            <span className="tabular">{t.artifactLevel(level)}</span>
          </span>
        </div>
      </div>
      {artifact.substats.length + artifact.unactivatedSubstats.length > 0 && (
        <div className="flex flex-col text-[12px]">
          {artifact.substats.map((substat, index) => (
            <SubstatRow
              key={substat.key}
              substat={substat}
              rolls={scoredRolls(mark?.substats[index])}
              history={history?.[index]}
            />
          ))}
          {artifact.unactivatedSubstats.map(substat => (
            <SubstatRow key={`pending-${substat.key}`} substat={substat} pending />
          ))}
        </div>
      )}
      {mark && (
        <div className="flex items-baseline justify-between gap-2 border-(--separator) border-t pt-1.5">
          <span className="text-(--warn) text-[11px]">{mark.mainFits ? "" : t.markOff}</span>
          <span className="flex items-baseline gap-1.5">
            <span className="tabular font-semibold text-[13px]">{mark.score.toFixed(1)}</span>
            <span className={cn("w-8 font-semibold text-[12px]", gradeTone(mark.grade))}>
              {mark.grade}
            </span>
          </span>
        </div>
      )}
    </PieceMenu>
  )
}

/** A substat's rolls, or 0 when its stat has no weight. */
function scoredRolls(mark: SubstatMark | undefined) {
  if (!mark) return undefined
  return mark.points > 0 ? mark.rolls : 0
}

/** Bar heights by tier (70% to 100% of the highest roll); the highest roll is also gold. */
const TIER_HEIGHTS = ["", "h-1", "h-[7px]", "h-2.5", "h-[13px]"]

/** Faint lines inside a bar where each lower tier's bar would end, to count its tier by. */
const TIER_LINES = ["bottom-[3px]", "bottom-[6px]", "bottom-[9px]"]

/** A roll as a bar as tall as its tier, gold for the highest; the starting roll is see-through. */
function Pip({ roll }: { roll: Roll }) {
  return (
    <span
      className={cn(
        "relative w-[5px] flex-none overflow-hidden rounded-[1.5px]",
        TIER_HEIGHTS[roll.tier],
        roll.tier >= 4 ? "bg-(--gold-fg)" : "bg-accent",
        roll.level === 0 && "opacity-50",
      )}
    >
      {TIER_LINES.slice(0, roll.tier - 1).map(line => (
        <span key={line} className={cn("absolute inset-x-0 h-px bg-surface/60", line)} />
      ))}
    </span>
  )
}

type SubstatProps = {
  substat: Substat
  pending?: boolean
  /** Its rolls by miao-plugin's count; 0 when it scores nothing. */
  rolls?: number
  /** Its rolls from the export's record, each a pip. */
  history?: Roll[]
}

/**
 * A substat with a pip for each roll, left to right; one that scores nothing is dimmed.
 * On hover, the level and value of each roll.
 */
function SubstatRow({ substat, pending, rolls, history }: SubstatProps) {
  const name = statName(substat.key)
  const unscored = rolls === 0
  const row = (
    <div
      className={cn(
        "flex h-5 min-w-0 items-center gap-2",
        pending || rolls === undefined ? "text-muted" : unscored && "opacity-60",
      )}
    >
      <span className={cn("w-21 flex-none truncate", pending && "w-auto flex-1")}>
        {pending ? `${name}${t.pending}` : name}
      </span>
      {!pending && (
        <span aria-hidden className="flex h-[13px] min-w-0 flex-1 items-end gap-[2px]">
          {history?.map((roll, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: rolls keep their order
            <Pip key={i} roll={roll} />
          ))}
        </span>
      )}
      <span className="tabular w-12 flex-none text-right">
        {formatStat(substat.key, substat.value)}
      </span>
    </div>
  )
  if (pending || rolls === undefined) return row
  const tip = history ? (
    <div className="flex flex-col gap-1 text-[12px]">
      {history.map((roll, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: rolls keep their order
          key={i}
          className="grid grid-cols-[32px_8px_36px_auto] items-end gap-2"
        >
          <span className="tabular text-muted">
            {roll.level === 0 ? t.rollStart : t.artifactLevel(roll.level)}
          </span>
          <span className="flex h-[13px] items-end">
            <Pip roll={roll} />
          </span>
          <span className="tabular text-muted">{60 + roll.tier * 10}%</span>
          <span className="tabular text-right">
            {roll.value === undefined ? "" : formatStat(substat.key, roll.value)}
          </span>
        </div>
      ))}
      {unscored && <span className="text-muted">{t.markNone}</span>}
    </div>
  ) : unscored ? (
    t.markNone
  ) : (
    t.markRolls(rolls.toFixed(1))
  )
  return (
    <Tip as="div" content={tip} className="min-w-0">
      {row}
    </Tip>
  )
}
