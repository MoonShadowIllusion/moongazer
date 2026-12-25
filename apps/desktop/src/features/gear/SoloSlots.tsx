// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { ChevronRight } from "lucide-react"
import { useState } from "react"
import { Fold } from "@/components/Fold"
import { Tip } from "@/components/Tip"
import { BY_WEIGHTS, buildsOf } from "@/domain/gear"
import { markOf } from "@/domain/gearMarks"
import { pinnedPiece } from "@/domain/gearPins"
import type { SoloGear, SoloSlot } from "@/domain/gearSolo"
import { changeBy, suggestedFive } from "@/domain/gearTeam"
import { type Artifact, SLOTS, type SlotKey } from "@/domain/good"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { Candidates } from "./Candidates"
import { changeText, SOME } from "./changes"
import { GearPieceMenu } from "./PieceTools"
import { OffMain, PinButton } from "./Pins"
import { SlotRow, Unrated } from "./SlotRow"
import type { GearProps } from "./useSolo"

const t = text.gear.pieces
const ROW = "border-(--separator) border-t first:border-t-0"

type Props = Pick<GearProps, "account" | "gear"> & {
  characterKey: string
  /** None before the character is worked out. */
  solo: SoloGear | null
  worn: readonly Artifact[]
  /** The five to be worn, and those of them the player tries. */
  five: readonly Artifact[]
  tries: readonly Artifact[]
  /** Whether nothing can be tried: the character keeps its pieces. */
  isFixed: boolean
  /** Tries a piece; the suggested one puts the slot back. */
  onTry: (artifact: Artifact, suggested: boolean) => void
}

/** The five slots, each with the piece worn and the one suggested; opened, what else could go there. */
export function SoloSlots(props: Props) {
  const { account, gear, characterKey, solo, worn, five, tries, isFixed, onTry } = props
  const [opened, setOpened] = useState<SlotKey | null>(null)
  const at = (pieces: readonly Artifact[], slot: SlotKey) =>
    pieces.find(({ slotKey }) => slotKey === slot)
  const build = buildsOf(gear, characterKey).find(({ id }) => id === solo?.member.by)
  return (
    <section
      aria-label={t.list}
      className="glass-inset flex min-w-0 flex-col rounded-[12px] bg-surface-secondary px-3 py-1"
    >
      {SLOTS.map(slot => {
        const old = at(worn, slot)
        const next = at(five, slot)
        const known = solo?.slots.find(each => each.slot === slot)
        const own = tries.some(({ slotKey }) => slotKey === slot)
        const pinned = pinnedPiece(gear.pins, characterKey, slot, account.artifacts)
        const piece = next ?? old
        const menu = {
          artifact: piece,
          artifacts: account.artifacts,
          mark: piece && markOf(gear.marks, piece),
        }
        const row = (
          <SlotRow slot={slot} characterKey={characterKey} old={old} next={next}>
            <Worth solo={solo} slot={known} stays={old === next} own={own} />
            {slot === "goblet" && old === next && solo?.member.unrated && <Unrated />}
            {next && next === pinned && <OffMain build={build} piece={next} />}
            {!isFixed && known && <OpenMark open={opened === slot} />}
          </SlotRow>
        )
        if (isFixed || !known || !solo) {
          return (
            <GearPieceMenu key={slot} {...menu} className={cn(ROW, "flex items-center gap-1")}>
              {row}
              {!isFixed && <PinButton {...{ account, gear, characterKey }} piece={next} />}
            </GearPieceMenu>
          )
        }
        const panel = `gear-slot-${slot}`
        const suggested = at(suggestedFive(solo.member), slot)
        return (
          <div key={slot} className={ROW}>
            <GearPieceMenu {...menu} className="-ml-2 flex items-center gap-1">
              <button
                type="button"
                aria-expanded={opened === slot}
                aria-controls={panel}
                onClick={() => setOpened(opened === slot ? null : slot)}
                className="group flex min-w-0 flex-1 cursor-pointer rounded-[8px] px-2 text-left transition-colors duration-150 hover:bg-default focus-visible:outline-2 focus-visible:outline-(--focus) focus-visible:-outline-offset-2 motion-reduce:transition-none"
              >
                {row}
              </button>
              <PinButton {...{ account, gear, characterKey }} piece={next} />
            </GearPieceMenu>
            {/* Out to the rows' edges here: the fold cuts what reaches past it. */}
            <div className="-mx-2">
              <Fold open={opened === slot} id={panel} className="flex flex-col gap-1 pb-2">
                <Candidates
                  slot={known}
                  characterKey={characterKey}
                  best={suggested}
                  isPinned={suggested !== undefined && suggested === pinned}
                  worn={old}
                  chosen={next}
                  erFloor={solo.member.erFloor}
                  onPick={artifact => onTry(artifact, artifact === suggested)}
                />
              </Fold>
            </div>
          </div>
        )
      })}
    </section>
  )
}

function OpenMark({ open }: { open: boolean }) {
  return (
    <span className="flex items-center gap-0.5 text-(--accent-text) text-[12px]">
      {open ? t.close : t.open}
      <ChevronRight
        aria-hidden
        className={cn("mg-fold-arrow size-3 flex-none", open && "rotate-90")}
      />
    </span>
  )
}

type WorthProps = { solo: SoloGear | null; slot?: SoloSlot; stays: boolean; own: boolean }

/** What changing only this piece does, or that it stays or is the player's. */
function Worth({ solo, slot, stays, own }: WorthProps) {
  if (own) return <span className="font-semibold">{t.own}</span>
  if (stays) return <span className="text-muted">{t.stays}</span>
  const next = solo?.tried?.next ?? solo?.member.next
  const by = next && slot?.back && changeBy(slot.back, next)
  if (!next || next.kind === BY_WEIGHTS || by === undefined || by < SOME) {
    return <span className="font-semibold">{t.swap}</span>
  }
  return (
    <Tip content={t.backTip} className="tabular font-semibold text-(--ok)">
      {changeText(next.kind, by)}
    </Tip>
  )
}
