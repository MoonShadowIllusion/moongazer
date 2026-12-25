// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { ChevronRight, Lock, LockOpen } from "lucide-react"
import { type ReactNode, useState } from "react"
import { Bar } from "@/components/Bar"
import { Fold } from "@/components/Fold"
import { GlyphIcon } from "@/components/GlyphIcon"
import { Tag } from "@/components/Tag"
import { Tip } from "@/components/Tip"
import { expLeft, upgradesLeft } from "@/domain/artifactValue"
import { BY_WEIGHTS } from "@/domain/gear"
import { type Marks, markOf } from "@/domain/gearMarks"
import {
  type CharacterSeeds,
  type Seed,
  type SeedGain,
  type SeedSlot,
  seedList,
} from "@/domain/gearSeeds"
import { type Artifact, SLOT_ICONS } from "@/domain/good"
import { statShort } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatAmount, formatNumber } from "@/lib/format"
import { ChanceRing } from "./ChanceRing"
import { changeText } from "./changes"
import { PieceIcon } from "./Face"
import { LevelPips } from "./LevelPips"
import { setName } from "./names"
import { MarkIcon, PieceTools } from "./PieceTools"
import { PieceBrief } from "./SlotRow"

const t = text.gear.seeds
/** The pieces a slot lists before the rest are asked for. */
const LISTED = 6
const ROW =
  "grid grid-cols-[minmax(0,1fr)_14px_48px_76px_56px] items-center gap-2 min-[1180px]:grid-cols-[minmax(0,1fr)_14px_48px_112px_80px] min-[1180px]:gap-3"

type Props = Marked & { seeds: CharacterSeeds; least: number }
type Marked = {
  marks: Marks
  /** The account's. */
  artifacts: readonly Artifact[]
}

/** Each slot with the piece suggested, and those worth levelling in its place. */
export function SeedSlots({ seeds, least, ...marked }: Props) {
  const { slots, kind } = seeds
  const lists = slots.map(slot => ({ slot, list: seedList(slot, least) }))
  // The bars are read against the largest gain on the page.
  const gains = lists.flatMap(({ list }) => list.seeds.flatMap(seed => gainOf(seed, least) ?? []))
  const most = {
    by: Math.max(0, ...gains.map(gain => gain.by)),
    recharge: Math.max(0, ...gains.map(gain => gain.recharge ?? 0)),
  }
  return (
    <div className="flex flex-col gap-3">
      <div aria-hidden className={cn(ROW, "px-3 text-[12px] text-muted")}>
        <span />
        <span />
        <span className="whitespace-nowrap text-center">{t.chance}</span>
        <span className="whitespace-nowrap text-right">
          {kind === BY_WEIGHTS ? t.gainRolls : t.gain}
        </span>
        <span className="text-right">{t.exp}</span>
      </div>
      {lists.map(({ slot, list }) => (
        <Slot
          key={slot.slot}
          {...marked}
          slot={slot}
          list={list}
          kind={kind}
          least={least}
          most={most}
        />
      ))}
    </div>
  )
}

/** Whether a piece is listed only for what it does along with others. */
const isAlong = ({ chance, together }: Seed, least: number) => chance < least && !!together

const gainOf = (seed: Seed, least: number) => (isAlong(seed, least) ? seed.together : seed.gain)

type Shared = Marked & Pick<CharacterSeeds, "kind"> & { least: number; most: Required<SeedGain> }

function Slot({
  slot: { slot, current },
  list: { seeds, stopped, below },
  ...shared
}: Shared & { slot: SeedSlot; list: ReturnType<typeof seedList> }) {
  const [open, setOpen] = useState(false)
  const more = seeds.slice(LISTED)
  const id = `gear-seeds-${slot}`
  const rows = (list: readonly Seed[], isStopped = false) =>
    list.map((seed, index) => (
      <SeedRow key={seed.artifact.guid ?? index} {...shared} seed={seed} isStopped={isStopped} />
    ))
  return (
    <section
      aria-label={text.game.slots[slot]}
      className="glass-inset flex min-w-0 flex-col rounded-[12px] bg-surface-secondary px-3 py-1"
    >
      <div className="flex min-h-9 items-center gap-2 text-[13px]">
        <GlyphIcon icon={SLOT_ICONS[slot]} className="size-4 flex-none" />
        <h3 className="font-semibold">{text.game.slots[slot]}</h3>
        <Tip
          content={t.currentTip(setName(current.setKey))}
          className="flex min-w-0 items-center gap-1.5 text-[12px] text-muted"
        >
          <PieceIcon artifact={current} className="size-6 rounded-[6px] text-[10px]" />
          <span className="truncate">{statShort(current.mainStatKey)}</span>
          <LevelPips artifact={current} />
        </Tip>
        <span className="ml-auto flex-none">
          {seeds.length > 0 ? (
            <Tag tone="ok" className="tabular">
              {t.count(seeds.length)}
            </Tag>
          ) : (
            <span className="text-[12px] text-muted">{t.none}</span>
          )}
        </span>
      </div>
      {upgradesLeft(current) > 0 && (
        <Row
          key={current.guid}
          {...shared}
          artifact={current}
          tags={<Tag tone="accent">{t.current}</Tag>}
        />
      )}
      {rows(seeds.slice(0, LISTED))}
      {more.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => setOpen(!open)}
            className="-mx-2 flex h-8 cursor-pointer items-center gap-1 rounded-[8px] border-transparent px-2 text-left text-[12px] text-muted transition-colors duration-150 hover:bg-default hover:text-foreground focus-visible:outline-2 focus-visible:outline-(--focus) motion-reduce:transition-none"
          >
            <ChevronRight
              aria-hidden
              className={cn("mg-fold-arrow size-3.5 flex-none", open && "rotate-90")}
            />
            {t.more(formatNumber(more.length))}
          </button>
          <Fold open={open} id={id}>
            {rows(more)}
          </Fold>
        </>
      )}
      {rows(stopped, true)}
      {seeds.length === 0 && below > 0 && (
        <p className="border-(--separator) border-t py-2 text-[12px] text-muted">
          {t.below(formatNumber(below))}
        </p>
      )}
    </section>
  )
}

/** One worth levelling, or one levelled some of the way that no longer is. */
function SeedRow({
  seed,
  isStopped,
  kind,
  least,
  most,
  ...marked
}: Shared & { seed: Seed; isStopped: boolean }) {
  const { artifact, chance } = seed
  const along = isAlong(seed, least)
  const gain = gainOf(seed, least)
  return (
    <Row
      {...marked}
      artifact={artifact}
      tags={
        <>
          {isStopped && <Tag tone="warn">{t.stop}</Tag>}
          {along && (
            <Tip content={t.togetherTip} className="flex">
              <Tag tone="accent">{t.together}</Tag>
            </Tip>
          )}
        </>
      }
      chance={!along && <ChanceRing chance={chance} isLow={isStopped} />}
      gain={
        gain &&
        !isStopped && (
          <>
            <span className="tabular whitespace-nowrap font-semibold text-(--ok) text-[13px]">
              {gain.recharge === undefined
                ? changeText(kind, gain.by)
                : text.gear.pieces.recharge(`+${gain.recharge.toFixed(1)}%`)}
            </span>
            <Bar
              tone="ok"
              value={
                gain.recharge === undefined ? gain.by / most.by : gain.recharge / most.recharge
              }
              className="h-1 w-full"
            />
          </>
        )
      }
    />
  )
}

type RowProps = Marked & {
  artifact: Artifact
  tags: ReactNode
  chance?: ReactNode
  gain?: ReactNode
}

function Row({ artifact, tags, chance, gain, marks, artifacts }: RowProps) {
  const mark = markOf(marks, artifact)
  return (
    <PieceTools
      artifact={artifact}
      artifacts={artifacts}
      mark={mark}
      className={cn(ROW, "border-(--separator) border-t py-2")}
    >
      {/* Where there is no room for the tags beside the piece, they go under it. */}
      <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="min-w-0 flex-[1_1_200px]">
          <PieceBrief artifact={artifact} />
        </span>
        <span className="ml-auto flex flex-wrap justify-end gap-1.5 empty:hidden">
          {tags}
          {artifact.location !== "" && <Tag outline>{text.gear.wearing}</Tag>}
          {mark && <MarkIcon mark={mark} />}
        </span>
      </span>
      <LockMark isLocked={artifact.lock} />
      <span className="flex justify-center">{chance}</span>
      <span className="flex min-w-0 flex-col items-end gap-1">{gain}</span>
      <span className="flex flex-col items-end gap-1 text-[12px]">
        <span className="tabular">{formatAmount(expLeft(artifact))}</span>
        <LevelPips artifact={artifact} />
      </span>
    </PieceTools>
  )
}

function LockMark({ isLocked }: { isLocked: boolean }) {
  const says = isLocked ? t.locked : t.unlocked
  const Icon = isLocked ? Lock : LockOpen
  return (
    <Tip content={says} className="flex text-muted">
      <Icon role="img" aria-label={says} size={14} />
    </Tip>
  )
}
