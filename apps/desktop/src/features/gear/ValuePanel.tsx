// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { Filter, LocateFixed } from "lucide-react"
import { useMemo } from "react"
import { ArtifactScore } from "@/components/ArtifactScore"
import { ArtifactSubstats } from "@/components/ArtifactSubstats"
import { FilterChip } from "@/components/FilterChip"
import { gradeTone } from "@/components/gradeTone"
import { Panel } from "@/components/Panel"
import { ScoreBullet } from "@/components/ScoreBullet"
import { ScoreChange } from "@/components/ScoreChange"
import { Tag, tagClass } from "@/components/Tag"
import { Tip } from "@/components/Tip"
import { GRADE_NAMES, gradeOf } from "@/domain/artifactMark"
import { chanceAbove, type PieceValue, pieceValue } from "@/domain/artifactValue"
import { formatStat, mainStatValue } from "@/domain/builds"
import { lockable } from "@/domain/ingame"
import { lookup, statShort } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { WINDOWS } from "@/lib/platform"
import { useGearViewStore } from "@/stores/gearViewStore"
import { askPiece } from "@/stores/ingameStore"
import { Face, PieceIcon } from "./Face"
import { MARKS, pressMark } from "./PieceTools"
import { LockState, ReasonMark, reasonText } from "./Reason"
import type { TidyRow } from "./useTidy"
import { chanceText, countedWearers, type ValuedWearer, type ValueTable } from "./values"

const t = text.gear.value
/** The grades whose characters are drawn one by one; those below are only counted. */
const DRAWN = GRADE_NAMES.slice(0, GRADE_NAMES.indexOf("C"))
/** The characters listed with their figures. */
const LISTED = 5
/** A gain smaller than a score shows is none. */
const SOME = 0.05

type Line = {
  wearer: ValuedWearer
  value: PieceValue
  wearing: boolean
  /** The score of the piece the character wears in the slot, when it is another. */
  worn: number | undefined
  /** For a piece below its highest level: the chance it ends above the worn one. */
  chance: number | undefined
}

type Props = {
  table: ValueTable
  tidy: TidyRow
  /** The grade kept from. */
  grade: string
  /** The account's, for finding the artifact in the game; none when the snapshot does not say. */
  uid: number | null
  /** Called before a mark, which may take the piece out of the list. */
  onMark: () => void
}

/**
 * Why an artifact is kept or not, and its value to every character counted: the characters by the
 * grade it would have on them, as their icons, those it would improve ringed, then the ones it
 * suits best with their figures against the piece each wears.
 */
export function ValuePanel({ table, tidy, grade, uid, onMark }: Props) {
  const valuedFor = useGearViewStore(s => s.valuedFor)
  const { showSimilar } = useGearViewStore.getState()
  const { artifact, setName, upgrades } = tidy.ranked.row
  const { slotKey, mainStatKey, setKey, rarity, level, location } = artifact
  const levelling = upgrades > 0
  const all = useMemo(() => table.rows.map(row => row.artifact), [table])
  const lines = useMemo(
    () =>
      countedWearers(table, valuedFor)
        .flatMap((index): Line[] => {
          const wearer = table.wearers[index]
          if (!wearer) return []
          const value = pieceValue(wearer.scorer, artifact)
          const wearing = location === wearer.wielder
          const worn = wearing ? undefined : wearer.worn[slotKey]
          // Only a worn score inside the range needs the spread of outcomes.
          const chance =
            worn === undefined || !levelling
              ? undefined
              : worn >= value.high
                ? 0
                : worn < value.low
                  ? 1
                  : chanceAbove(wearer.scorer, artifact, worn)
          return [{ wearer, value, wearing, worn, chance }]
        })
        .sort((a, b) => b.value.score - a.value.score),
    [table, valuedFor, artifact, slotKey, location, levelling],
  )
  const bands = DRAWN.map(grade => ({
    grade,
    lines: lines.filter(line => gradeOf(line.value.score) === grade),
  })).filter(band => band.lines.length > 0)
  const rest = lines.length - bands.reduce((sum, band) => sum + band.lines.length, 0)
  const main = mainStatValue(rarity, mainStatKey, level)
  return (
    <Panel className="gap-3 min-[900px]:max-h-[calc(100vh-66px)]">
      <div className="flex items-center gap-3">
        <PieceIcon artifact={artifact} className="size-12 text-[16px]" />
        <div className="flex min-w-0 flex-1 flex-col">
          <Tip as="h2" whenCut content={setName} className="truncate font-semibold text-[16px]">
            {setName}
          </Tip>
          <span className="truncate text-[12px] text-muted">
            {text.game.slots[slotKey]} · {statShort(mainStatKey, main !== undefined)}
            {main !== undefined && ` ${formatStat(mainStatKey, main)}`} ·{" "}
            {text.artifacts.level(level)}
          </span>
          <span className="truncate text-[12px] text-muted">
            {location
              ? text.artifacts.wielder(lookup("characters", location).name)
              : text.artifacts.unequipped}
          </span>
        </div>
        <LockState isLocked={artifact.lock} change={tidy.change} />
      </div>
      <ArtifactSubstats artifact={artifact} short />
      <div className="flex flex-col gap-2 border-(--separator) border-t pt-3">
        <div className="flex items-start gap-2 text-[12px]">
          <ReasonMark {...tidy} grade={grade} />
          <span className="min-w-0 text-muted leading-5">{reasonText(tidy.reason, grade)}</span>
        </div>
        {lockable(artifact) && (
          <div className="flex gap-1.5">
            {MARKS.map(({ mark, icon: Icon, label }) => (
              <FilterChip
                key={mark}
                size="sm"
                pressed={tidy.mark === mark}
                onPress={() => {
                  onMark()
                  pressMark(all, artifact, mark)
                }}
              >
                <Icon aria-hidden size={14} />
                {label}
              </FilterChip>
            ))}
          </div>
        )}
      </div>
      {/* The buttons below stay in view in a low window. */}
      <div className="-mx-5 flex min-h-0 flex-col gap-3 overflow-y-auto px-5">
        <div className="flex flex-col gap-2 border-(--separator) border-t pt-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <h3 className="font-semibold text-[13px]">{t.detail}</h3>
            <span className="flex items-center gap-1.5 text-[12px] text-muted">
              <span className="size-2.5 rounded-full border-2 border-(--ok)" />
              {t.better}
            </span>
          </div>
          <ul className="flex flex-col gap-1.5">
            {bands.map(({ grade, lines }) => (
              <li key={grade} className="flex items-start gap-2">
                <span
                  className={cn(
                    "w-9 flex-none pt-1.5 font-semibold text-[12px] leading-[1.4]",
                    gradeTone(grade),
                  )}
                >
                  {grade}
                </span>
                <span className="flex min-w-0 flex-1 flex-wrap gap-1 rounded-[8px] bg-surface-secondary p-1">
                  {lines.map(line => (
                    <Mark key={line.wearer.character.key} line={line} />
                  ))}
                </span>
              </li>
            ))}
          </ul>
          {rest > 0 && <span className="text-[12px] text-muted">{t.rest("C", rest)}</span>}
        </div>
        <div className="flex flex-col gap-2 border-(--separator) border-t pt-3">
          <h3 className="font-semibold text-[13px]">{t.top}</h3>
          <ul className="flex flex-col gap-2 text-[12px]">
            {lines.slice(0, LISTED).map(line => (
              <Listed key={line.wearer.character.key} line={line} setKey={setKey} />
            ))}
          </ul>
          <span className="text-[12px] text-muted">{t.mark}</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Tip content={t.similarTip} className="flex">
          <Button variant="tertiary" size="sm" onPress={() => showSimilar(artifact)}>
            <Filter aria-hidden size={14} />
            {t.similar}
          </Button>
        </Tip>
        {WINDOWS && uid !== null && lockable(artifact) && (
          <Button
            variant="tertiary"
            size="sm"
            onPress={() => askPiece(uid, all, { guid: artifact.guid, lock: null })}
          >
            <LocateFixed aria-hidden size={14} />
            {text.ingame.locate.button}
          </Button>
        )}
      </div>
    </Panel>
  )
}

const improves = ({ value, worn, wearing }: Line) =>
  !wearing && (worn === undefined || value.score - worn >= SOME)

/** A character's name with a tag when the piece is of a set its builds wear. */
function WearerName({ wearer, setKey }: { wearer: ValuedWearer; setKey: string }) {
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1.5">
      <Tip whenCut content={wearer.name} className="min-w-0 truncate">
        {wearer.name}
      </Tip>
      {wearer.sets.has(setKey) && (
        <Tip content={t.inSetTip} className={tagClass({ tone: "accent" })}>
          {t.inSet}
        </Tip>
      )}
    </span>
  )
}

/** A character's icon in its grade's row, ringed when the piece would improve on what it wears. */
function Mark({ line }: { line: Line }) {
  const { wearer, value, wearing, worn } = line
  return (
    <Tip
      content={
        <span className="flex flex-col gap-0.5">
          <span>
            {wearer.name} · {value.score.toFixed(1)}
          </span>
          <span className="text-muted">{note(line)}</span>
        </span>
      }
      className="flex"
    >
      <Face
        characterKey={wearer.character.key}
        className={cn(
          "size-7 text-[11px]",
          wearing
            ? "outline-2 outline-accent"
            : improves(line) && worn !== undefined && "outline-2 outline-(--ok)",
        )}
      />
    </Tip>
  )
}

/** How the piece compares with the one a character wears, in words. */
function note({ wearing, worn, chance }: Line) {
  if (wearing) return text.gear.wearing
  if (worn === undefined) return t.emptySlot
  const now = t.worn(worn.toFixed(1))
  return chance === undefined ? now : `${now} · ${t.beats(chanceText(chance))}`
}

function Listed({ line, setKey }: { line: Line; setKey: string }) {
  const { wearer, value, wearing, worn, chance } = line
  const ranged = value.high > value.low
  return (
    <li className="flex flex-col gap-1">
      <span className="flex items-center gap-2">
        <Face characterKey={wearer.character.key} className="size-6 text-[10px]" />
        <WearerName wearer={wearer} setKey={setKey} />
        <ArtifactScore score={value.score} className="text-[13px]" />
        <span className="flex min-w-[4.5em] flex-none justify-end">
          {wearing ? (
            <Tag>{text.gear.wearing}</Tag>
          ) : worn === undefined ? (
            <span className="text-muted">{t.emptySlot}</span>
          ) : chance === undefined ? (
            <ScoreChange by={value.score - worn} />
          ) : (
            <span className={cn("tabular", chance >= 0.5 ? "text-(--ok)" : "text-muted")}>
              {chanceText(chance)}
            </span>
          )}
        </span>
      </span>
      <span className="flex items-center gap-2 pl-8">
        <ScoreBullet
          score={value.score}
          mark={worn}
          range={ranged ? value : undefined}
          className="h-1.5 flex-1"
        />
        {ranged && (
          <span className="tabular flex-none text-[11px] text-muted">
            {t.range(value.low.toFixed(1), value.high.toFixed(1))}
          </span>
        )}
      </span>
    </li>
  )
}
