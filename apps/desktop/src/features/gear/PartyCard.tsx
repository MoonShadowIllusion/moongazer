// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { ChevronDown, Crown, Plus, TriangleAlert, X } from "lucide-react"
import type { ReactNode } from "react"
import { Bar } from "@/components/Bar"
import { LabeledSelect } from "@/components/LabeledSelect"
import { iconTone } from "@/components/RarityChip"
import { Tip } from "@/components/Tip"
import type { GearData } from "@/domain/gear"
import type { Loss } from "@/domain/gearParty"
import type { Group } from "@/domain/gearTeam"
import type { Character } from "@/domain/good"
import { characterData } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { changeText, toneOf } from "./changes"
import { Face } from "./Face"
import { MemberPicker } from "./MemberPicker"
import { TOLD } from "./parties"
import { buildOptions } from "./picking"
import { noteOf } from "./TeamCard"
import type { Listed } from "./teamGroups"

const t = text.gear.party
const CARD = "glass-inset relative flex min-w-0 flex-col rounded-[12px] p-2.5"
/** The loss, in percent, that fills the bar. */
const FULL = 25

type Props = {
  character: Character
  gear: GearData
  /** What it is geared by in the party. */
  by: string
  isMain: boolean
  /** What picking comes to; none before it is worked out. */
  result?: { group: Group; listed: Listed; loss: Loss }
  /** Whether that is not of what is asked for now. */
  stale: boolean
  /** The characters to put in its place. */
  others: readonly string[]
  open: boolean
  /** The id of what it opens. */
  panel: string
  onToggle: () => void
  onBuild: (by: string) => void
  onMain: () => void
  onReplace: (characterKey: string) => void
  /** None for the last member. */
  onRemove?: () => void
}

/** A member of the party: how it is geared there, what that comes to, and what the others cost it. */
export function PartyCard(props: Props) {
  const { character, gear, by, isMain, result, stale, others, open, panel } = props
  const { key, constellation, level } = character
  const { name, rarity } = characterData(key)
  return (
    <div
      className={cn(
        CARD,
        "gap-2",
        open
          ? "bg-(--accent-soft) outline-2 outline-(--accent) -outline-offset-2"
          : "bg-surface-secondary",
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <MemberPicker
          label={t.replace(name)}
          characterKeys={others}
          onPick={props.onReplace}
          className="size-10 min-w-0 flex-none rounded-full p-0"
        >
          <Face characterKey={key} className={cn("size-10 text-[14px]", iconTone(rarity))} />
        </MemberPicker>
        <span className="flex min-w-0 flex-1 flex-col">
          <Tip whenCut content={name} className="mr-12 min-w-0 truncate font-semibold text-[13px]">
            {name}
          </Tip>
          <span className="tabular truncate text-[12px] text-muted">
            {t.level(constellation, level)}
          </span>
        </span>
      </div>
      <div className="absolute top-1.5 right-1.5 flex">
        <CardButton label={t.main} tip={t.mainTip} isOn={isMain} onPress={props.onMain}>
          <Crown aria-hidden className="size-3.5" />
        </CardButton>
        {props.onRemove && (
          <CardButton label={t.remove(name)} tip={t.removeTip} onPress={props.onRemove}>
            <X aria-hidden className="size-3.5" />
          </CardButton>
        )}
      </div>
      <LabeledSelect
        label={t.buildOf(name)}
        mark={false}
        size="s"
        fitList
        value={by}
        options={buildOptions(gear, key)}
        onChange={props.onBuild}
        className="w-full min-w-0"
      />
      {result && (
        <div
          className={cn(
            "flex flex-1 flex-col gap-2 transition-opacity duration-200 motion-reduce:transition-none",
            stale && "opacity-50",
          )}
        >
          <Result {...result} gear={gear} />
          <Alone loss={result.loss} />
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panel}
            onClick={props.onToggle}
            className="-mr-1 mt-auto flex cursor-pointer items-center gap-0.5 self-end rounded-[6px] px-1 text-(--accent-text) text-[12px] focus-visible:outline-2 focus-visible:outline-(--focus)"
          >
            {open ? text.gear.pieces.close : text.gear.builds.seeSwaps}
            <ChevronDown
              aria-hidden
              className={cn("mg-fold-arrow size-3.5 flex-none", open && "rotate-180")}
            />
          </button>
        </div>
      )}
    </div>
  )
}

type CardButtonProps = {
  label: string
  tip: string
  /** For one that stays pressed. */
  isOn?: boolean
  onPress: () => void
  children: ReactNode
}

function CardButton({ label, tip, isOn, onPress, children }: CardButtonProps) {
  return (
    <Tip content={tip} className="flex">
      <Button
        variant={isOn ? "primary" : "ghost"}
        isIconOnly
        aria-label={label}
        aria-pressed={isOn}
        onPress={onPress}
        className={cn("size-6 min-w-0 rounded-[6px]", !isOn && "text-muted hover:text-foreground")}
      >
        {children}
      </Button>
    </Tip>
  )
}

/** What is to be done about the member in a few words, and how much it does. */
function Result({ group, listed, gear }: { group: Group; listed: Listed; gear: GearData }) {
  const { member, by } = listed
  const { kept, closest, keeping, now } = member
  const amount = group !== "stay" && !closest && by !== undefined && (
    <span className={toneOf(by)}>{changeText((keeping?.now ?? now).kind, by)}</span>
  )
  const note = group === "stay" && !kept ? text.gear.team.same : noteOf(listed, group, gear)
  return (
    <div className="tabular flex min-w-0 flex-col">
      <strong className="flex items-center gap-1.5 font-semibold text-[14px]">
        {group === "stay" && <span className="text-muted">{text.gear.team.groups.stay}</span>}
        {group === "choose" && (
          <span className="flex items-center gap-1 text-(--warn)">
            <TriangleAlert aria-hidden size={14} className="flex-none" />
            {text.gear.team.groups.choose}
          </span>
        )}
        {amount}
      </strong>
      <Tip whenCut content={note} className="truncate text-[12px] text-muted">
        {note}
      </Tip>
    </div>
  )
}

/** What picking with the others costs the member. */
function Alone({ loss: { by = 0, recharge, broken } }: { loss: Loss }) {
  const says = broken
    ? t.aloneBuild
    : recharge >= TOLD
      ? t.aloneRecharge(`\u2212${recharge.toFixed(1)}%`)
      : by >= TOLD
        ? t.alone(`\u2212${by.toFixed(1)}%`)
        : t.aloneSame
  return (
    <div className="flex flex-col gap-1">
      <Bar value={by / FULL} tone="warn" className="h-1" />
      <span
        className={cn("tabular text-[12px]", says === t.aloneSame ? "text-muted" : "text-(--warn)")}
      >
        {says}
      </span>
    </div>
  )
}

/** An empty place of the party. */
export function AddCard({
  characterKeys,
  onPick,
}: {
  characterKeys: readonly string[]
  onPick: (characterKey: string) => void
}) {
  return (
    <MemberPicker
      label={t.add}
      characterKeys={characterKeys}
      onPick={onPick}
      className="btn-own-bg h-full min-h-[104px] w-full min-w-0 flex-col gap-1 rounded-[12px] border border-(--field-border) border-dashed font-normal text-[13px] text-muted transition-colors duration-200 hover:text-foreground motion-reduce:transition-none"
    >
      <Plus aria-hidden className="size-4" />
      {t.add}
    </MemberPicker>
  )
}
