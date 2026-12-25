// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { Pin } from "lucide-react"
import { LinkButton } from "@/components/LinkButton"
import { Tag } from "@/components/Tag"
import { Tip } from "@/components/Tip"
import { wielderKey } from "@/domain/builds"
import { buildNeed, type GearBuild } from "@/domain/gear"
import { type IdlePin, idlePins, pinnedPiece, withoutPin, withPin } from "@/domain/gearPins"
import type { Artifact, SlotKey } from "@/domain/good"
import { characterData } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { useGearStore } from "@/stores/gearStore"
import type { GearProps } from "./useSolo"

const t = text.gear.pins

const unpin = (characterKey: string, slot: SlotKey) =>
  useGearStore
    .getState()
    .change(data => ({ ...data, pins: withoutPin(data.pins, characterKey, slot) }))

type Props = Pick<GearProps, "account" | "gear"> & {
  characterKey: string
  /** The piece the row it ends has for the character. */
  piece: Artifact | undefined
}

/** Pins a piece to the character, or takes the pin off; keeps its room on a row without a piece. */
export function PinButton({ account, gear, characterKey, piece }: Props) {
  if (!piece) return <span className="w-7 flex-none" />
  const { slotKey } = piece
  const { artifacts } = account
  const pinned = pinnedPiece(gear.pins, characterKey, slotKey, artifacts) === piece
  const press = () => {
    if (pinned) return unpin(characterKey, slotKey)
    useGearStore
      .getState()
      .change(data => ({ ...data, pins: withPin(data.pins, artifacts, characterKey, piece) }))
  }
  return (
    <Tip content={pinned ? t.unpin : t.pinTip} className="flex flex-none">
      <Button
        variant="ghost"
        isIconOnly
        aria-label={t.pinOf(text.game.slots[slotKey])}
        aria-pressed={pinned}
        onPress={press}
        className={cn(
          "btn-s min-w-0",
          pinned ? "text-(--accent-text)" : "text-muted hover:text-foreground",
        )}
      >
        {/* Sized by class: the button sets its icons to 16 px. */}
        <Pin aria-hidden className="size-3.5" fill={pinned ? "currentColor" : "none"} />
      </Button>
    </Tip>
  )
}

/** That a pinned piece does not have a main stat of the build. */
export function OffMain({ build, piece }: { build?: GearBuild; piece: Artifact }) {
  const mains = build && buildNeed(build).mains[piece.slotKey]
  if (!mains || mains.length === 0 || mains.includes(piece.mainStatKey)) return null
  return <Tag tone="warn">{text.gear.pieces.offMain}</Tag>
}

/** The character's pins that do nothing now, each with why and a button to take it off. */
export function IdlePins({ account, gear, characterKey }: Omit<Props, "piece">) {
  return idlePins(gear, account, characterKey).map(pin => (
    <div key={pin.slot} className="flex flex-wrap items-center gap-x-2 text-[12px] text-(--warn)">
      {whyIdle(pin, characterKey)}
      <LinkButton arrow={false} label={t.unpin} onPress={() => unpin(characterKey, pin.slot)} />
    </div>
  ))
}

function whyIdle({ slot, keptBy }: IdlePin, characterKey: string) {
  const name = text.game.slots[slot]
  if (keptBy === undefined) return t.gone(name)
  return keptBy === wielderKey(characterKey)
    ? t.ownKept(name)
    : t.othersKept(name, characterData(keptBy).name)
}
