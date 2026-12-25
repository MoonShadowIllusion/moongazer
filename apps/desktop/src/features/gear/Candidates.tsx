// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Tag } from "@/components/Tag"
import type { Candidate, SoloSlot } from "@/domain/gearSolo"
import { changeBy } from "@/domain/gearTeam"
import type { Artifact } from "@/domain/good"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { changeText, kindName, SOME } from "./changes"
import { whole } from "./Readings"
import { PieceBrief, WornBy } from "./SlotRow"

const t = text.gear.pieces

type Props = {
  slot: SoloSlot
  characterKey: string
  /** The piece suggested, the one worn, and the one that is to be worn now. */
  best?: Artifact
  /** Whether the piece suggested is there since the player pinned it. */
  isPinned: boolean
  worn?: Artifact
  chosen?: Artifact
  erFloor?: number
  onPick: (artifact: Artifact) => void
}

/** What else could go in a slot, each against the piece suggested; pressing one tries it. */
export function Candidates({ slot, best, isPinned, onPick, ...rest }: Props) {
  const { candidates } = slot
  const base = candidates.find(({ artifact }) => artifact === best)?.reading
  const kind = kindName((base ?? candidates[0]?.reading)?.kind ?? "damage")
  const fitting = candidates.filter(({ fits }) => fits)
  const others = candidates.filter(({ fits }) => !fits)
  const list = (shown: readonly Candidate[]) => (
    <ul className="flex flex-col gap-0.5">
      {shown.map((candidate, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: pieces have no id of their own, and a row keeps nothing
        <li key={index}>
          <Row
            {...rest}
            best={best}
            isPinned={isPinned}
            candidate={candidate}
            by={base && changeBy(base, candidate.reading)}
            onPick={onPick}
          />
        </li>
      ))}
    </ul>
  )
  return (
    <>
      <p className="px-2 text-[12px] text-muted">
        {fitting.length > 1 ? t.candidates(kind, isPinned) : t.noCandidates}
      </p>
      {list(fitting)}
      {others.length > 0 && (
        <>
          <p className="px-2 pt-1 text-[12px] text-muted">{t.others}</p>
          {list(others)}
        </>
      )}
    </>
  )
}

type RowProps = Omit<Props, "slot"> & {
  candidate: Candidate
  /** How it compares with the piece suggested, as changeBy has it. */
  by?: number
}

function Row(props: RowProps) {
  const { candidate, by, characterKey, best, isPinned, worn, chosen, erFloor, onPick } = props
  const { artifact, reading, offSet, offMain, fits } = candidate
  const er = reading.stats.enerRech_
  return (
    <button
      type="button"
      aria-pressed={artifact === chosen}
      onClick={() => onPick(artifact)}
      className={cn(
        "grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto_56px] items-center gap-2 rounded-[8px] px-2 py-1.5 text-left transition-colors duration-150 hover:bg-default focus-visible:outline-2 focus-visible:outline-(--focus) focus-visible:-outline-offset-2 motion-reduce:transition-none",
        artifact === chosen && "bg-(--accent-soft) hover:bg-(--accent-soft)",
      )}
    >
      <PieceBrief artifact={artifact} />
      <span className="flex flex-wrap justify-end gap-1">
        {artifact === best &&
          (isPinned ? <Tag tone="accent">{text.gear.pins.on}</Tag> : <Tag tone="ok">{t.best}</Tag>)}
        {artifact === worn && <Tag outline>{t.current}</Tag>}
        <WornBy artifact={artifact} characterKey={characterKey} />
        {reading.short > 0 && erFloor !== undefined && (
          <Tag tone="warn">{t.recharge(whole("enerRech_", er, { min: erFloor }))}</Tag>
        )}
        {offSet && <Tag tone="warn">{t.offSet}</Tag>}
        {offMain && <Tag tone="warn">{t.offMain}</Tag>}
        {!fits && !offSet && !offMain && <Tag tone="warn">{t.offRange}</Tag>}
      </span>
      <span
        className={cn(
          "tabular text-right font-semibold text-[13px]",
          by === undefined || Math.abs(by) < SOME
            ? "text-muted"
            : by > 0
              ? "text-(--ok)"
              : "text-(--warn)",
        )}
      >
        {artifact === best || by === undefined || Math.abs(by) < SOME
          ? "\u2014"
          : changeText(reading.kind, by)}
      </span>
    </button>
  )
}
