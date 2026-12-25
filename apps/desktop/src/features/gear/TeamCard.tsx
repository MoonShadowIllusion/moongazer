// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { PencilLine, Pin } from "lucide-react"
import { CARD_CLICK } from "@/components/Panel"
import { Tip } from "@/components/Tip"
import { buildsOf, type GearData } from "@/domain/gear"
import { type Group, mendsRecharge, swaps, type Waiting } from "@/domain/gearTeam"
import { characterData } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { changeText, kindName, priceOf, toneOf } from "./changes"
import { Face } from "./Face"
import { byName } from "./names"
import { isCustom } from "./picking"
import { rechargeChange } from "./Readings"
import type { Listed } from "./teamGroups"

const t = text.gear.team
/** The cards' own margin sets the rows apart, so that a closed panel between two takes no room. */
const CARD =
  "glass mb-2 flex min-w-0 items-center gap-2.5 rounded-[12px] border border-border bg-surface px-3 py-2 text-left"

/** A character before the pieces are worked out. */
export function WaitingCard({ character }: Pick<Waiting, "character">) {
  const { name } = characterData(character.key)
  return (
    <div className={CARD}>
      <Face characterKey={character.key} className="size-9 text-[13px]" />
      <span className="min-w-0 truncate font-semibold text-[13px]">{name}</span>
    </div>
  )
}

type Props = {
  listed: Listed
  group: Group
  gear: GearData
  open: boolean
  id: string
  /** The id of what it opens. */
  panel: string
  onToggle: () => void
}

/** One character of the list: what is to be done about it in a few words, and how much it does. */
export function TeamCard({ listed, group, gear, open, id, panel, onToggle }: Props) {
  const { member, by } = listed
  const { key } = member.character
  const { name } = characterData(key)
  const note = noteOf(listed, group, gear)
  return (
    <button
      type="button"
      id={id}
      aria-expanded={open}
      aria-controls={panel}
      onClick={onToggle}
      className={cn(CARD, CARD_CLICK, open && "border-accent hover:border-accent")}
    >
      <Face characterKey={key} className="size-9 text-[13px]" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <Tip whenCut content={name} className="min-w-0 truncate font-semibold text-[13px]">
            {name}
          </Tip>
          {isCustom(gear, key) && (
            <Tip content={text.gear.rail.statuses.own} className="flex flex-none">
              <PencilLine role="img" aria-label={text.gear.rail.statuses.own} size={12} />
            </Tip>
          )}
          {member.pins.length > 0 && (
            <Tip content={text.gear.pins.some} className="flex flex-none text-(--accent-text)">
              <Pin role="img" aria-label={text.gear.pins.some} size={12} fill="currentColor" />
            </Tip>
          )}
        </span>
        <Tip whenCut content={note} className="tabular truncate text-[12px] text-muted">
          {note}
        </Tip>
      </span>
      {group !== "stay" && !member.closest && by !== undefined && (
        <span
          className={cn("tabular flex-none font-semibold text-[13px]", toneOf(by) ?? "text-muted")}
        >
          {changeText((member.keeping ?? member).now.kind, by)}
        </span>
      )}
    </button>
  )
}

/** Why the character is where it is. */
export function noteOf({ member, lower, ceded }: Listed, group: Group, gear: GearData) {
  const { character, now, next, by, erFloor, keeping } = member
  const builds = buildsOf(gear, character.key)
  if (member.kept) return text.gear.solo.kept
  if (member.closest) return t.noMatch
  if (group === "stay" || !next) return byName(by, builds)
  const count = swaps(member).length
  const price = priceOf(member, builds)
  if (group === "change") {
    if (ceded) return t.ceded
    if (price === "pins") return t.pinned
    return lower ? t.chosen : `${kindName(next.kind)} \u00b7 ${t.change(count)}`
  }
  // The number beside it is what keeping the sets comes to.
  if (keeping) {
    return mendsRecharge(keeping.now, keeping.next)
      ? t.recharge(rechargeChange(keeping.now, keeping.next, erFloor))
      : `${text.gear.by.current} \u00b7 ${t.change(keeping.swaps)}`
  }
  if (mendsRecharge(now, next) || price === "recharge") {
    return t.recharge(rechargeChange(now, next, erFloor))
  }
  return price === "sets" ? t.sets(count) : t.change(count)
}
