// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { ChevronRight } from "lucide-react"
import { Fragment, useMemo, useState } from "react"
import { FilterChip } from "@/components/FilterChip"
import { Fold } from "@/components/Fold"
import { Segmented } from "@/components/Segmented"
import { Tag } from "@/components/Tag"
import type { Account } from "@/domain/account"
import { elementOf } from "@/domain/builds"
import { ELEMENTS } from "@/domain/elements"
import {
  buildNeed,
  type GearBuild,
  type GearData,
  goalOf,
  MAIN_OPTIONS,
  MAIN_SLOTS,
  type MainSlot,
  piecesOf,
  rangesOf,
  weightsOf,
  wornWay,
} from "@/domain/gear"
import type { BuildGoals } from "@/domain/gearTeamSearch"
import type { Artifact, Character } from "@/domain/good"
import { statName } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { EditRow, GoalEditor } from "./GoalEditor"
import { setName } from "./names"
import { SetIcon } from "./SetIcon"
import { SetsPicker } from "./SetsPicker"
import { WeightsEditor } from "./WeightsEditor"

const t = text.gear.builds
const MODES = ["any", "four", "two"] as const
type Mode = (typeof MODES)[number]

type Props = {
  account: Account
  gear: GearData
  character: Character
  /** The build in use; none while the character is geared by none of them. */
  build: GearBuild | undefined
  /** What to say then. */
  unused: string
  /** What the builds go by, and the entries there are; none until known. */
  goals: BuildGoals | undefined
  /** The pieces the character wears. */
  worn: readonly Artifact[]
  /** The pieces the build comes to; none until they are worked out. */
  found?: readonly Artifact[]
  onChange: (build: GearBuild) => void
  onDelete: () => void
  /** Puts the default builds back; none while they are there. */
  onRestore?: () => void
}

/** The build in use, each part of it to change; every change is saved at once. */
export function BuildEditor(props: Props) {
  const { account, gear, character, build, unused, goals, worn, found } = props
  const { onChange, onDelete, onRestore } = props
  const { key } = character
  const [advanced, setAdvanced] = useState(false)
  const goal = build && goals?.builds[build.id]
  const asked = goalOf(character, build)
  const actions = (
    <div className="ml-auto flex gap-1.5">
      {onRestore && (
        <Button variant="tertiary" className="btn-s" onPress={onRestore}>
          {t.restore}
        </Button>
      )}
      {build && (
        <Button variant="tertiary" className="btn-s" onPress={onDelete}>
          {t.delete}
        </Button>
      )}
    </div>
  )
  return (
    <section
      aria-label={t.editor}
      className="glass-inset flex min-w-0 flex-col rounded-[12px] bg-surface-secondary px-3 py-1.5"
    >
      {build ? (
        <>
          <EditRow label={t.name}>
            <input
              aria-label={t.name}
              value={build.name}
              placeholder={t.namePlaceholder}
              maxLength={40}
              onChange={e => onChange({ ...build, name: e.currentTarget.value })}
              className="mg-field h-7 min-w-[120px] max-w-[260px] flex-1 rounded-[8px] border bg-(--field-background) px-2.5 text-[13px] text-foreground outline-none placeholder:text-muted"
            />
            {actions}
          </EditRow>
          <SetsRow build={build} account={account} worn={worn} found={found} onChange={onChange} />
          {MAIN_SLOTS.map(slot => (
            <MainsRow key={slot} slot={slot} build={build} characterKey={key} onChange={onChange} />
          ))}
          {goals && goal && (
            <GoalEditor
              build={build}
              goal={goal}
              entries={goals.entries}
              characterKey={key}
              limits={rangesOf(asked)}
              floorFrom={asked.floorFrom}
              onChange={onChange}
            />
          )}
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2 py-2 text-[13px] text-muted">
          <p>{unused}</p>
          {actions}
        </div>
      )}
      <button
        type="button"
        aria-expanded={advanced}
        aria-controls="gear-advanced"
        onClick={() => setAdvanced(!advanced)}
        className="-mx-2 my-0.5 flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] px-2 text-left text-[13px] text-muted transition-colors duration-150 hover:bg-default hover:text-foreground focus-visible:outline-2 focus-visible:outline-(--focus) motion-reduce:transition-none"
      >
        <ChevronRight
          aria-hidden
          className={cn("mg-fold-arrow size-3.5 flex-none", advanced && "rotate-90")}
        />
        {t.advanced}
        {weightsOf(gear, key) && <Tag tone="accent">{t.customWeights}</Tag>}
      </button>
      <Fold open={advanced} id="gear-advanced" className="flex flex-col gap-3 pb-2">
        <WeightsEditor account={account} gear={gear} character={character} />
      </Fold>
    </section>
  )
}

type PartProps = { build: GearBuild; onChange: (build: GearBuild) => void }

/** Four squares for four of the slots: of one color for one set, of two for two sets. */
function Squares({ two }: { two: boolean }) {
  return (
    <span aria-hidden className="flex gap-0.5">
      {[0, 1, 2, 3].map(at => (
        <span
          key={at}
          className={cn(
            "size-1.5 rounded-[2px]",
            two && at > 1 ? "bg-(--gold-fg)" : "bg-(--accent-text)",
          )}
        />
      ))}
    </span>
  )
}

/** The sets a build picks from: any, four pieces of one of them, or two each of two of them. */
function SetsRow({
  build,
  account: { artifacts },
  worn,
  found,
  onChange,
}: PartProps & Pick<Props, "account" | "worn" | "found">) {
  const picked = useMemo(() => [...new Set(build.sets)], [build.sets])
  // Where the switch was put, for as long as no set is ticked.
  const [empty, setEmpty] = useState<Mode>("any")
  const mode: Mode = picked.length === 0 ? empty : piecesOf(build) === 4 ? "four" : "two"
  const owned = useMemo(() => {
    const counts = new Map<string, number>()
    for (const { setKey } of artifacts) counts.set(setKey, (counts.get(setKey) ?? 0) + 1)
    return counts
  }, [artifacts])
  /** The set a build starts with: the one the character wears the most of. */
  const usual = () => {
    const counts = new Map<string, number>()
    for (const { setKey } of worn) counts.set(setKey, (counts.get(setKey) ?? 0) + 1)
    return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0]
  }
  const set = (sets: string[], pieces: 4 | 2) =>
    onChange({ ...build, sets, pieces: sets.length > 0 ? pieces : undefined })
  const setMode = (next: Mode) => {
    setEmpty(next)
    if (next === "any") return set([], 4)
    const one = usual()
    set(picked.length > 0 ? picked : one ? [one] : [], next === "four" ? 4 : 2)
  }
  const need = buildNeed(build)
  const way = found && need.ways.length > 1 ? wornWay(found, need) : undefined
  return (
    <EditRow label={t.sets}>
      <Segmented
        label={t.modeLabel}
        value={mode}
        options={MODES.map(value => ({
          value,
          label:
            value === "any" ? (
              t.modes[value]
            ) : (
              <span className="flex items-center gap-1.5">
                <Squares two={value === "two"} />
                {t.modes[value]}
              </span>
            ),
        }))}
        onPick={setMode}
        size="s"
        className="bg-surface"
      />
      {mode !== "any" && (
        <SetsPicker
          pieces={mode === "four" ? 4 : 2}
          picked={picked}
          owned={owned}
          onChange={sets => {
            // Unticking the last set leaves the switch, and so this list, where it is.
            setEmpty(mode)
            set(sets, mode === "four" ? 4 : 2)
          }}
        />
      )}
      {way && (
        <p className="tabular flex basis-full flex-wrap items-center gap-x-1.5 gap-y-1 py-0.5 text-[12px]">
          <span className="text-muted">{t.result}</span>
          {way.map(({ key, count }, at) => (
            <Fragment key={key}>
              {at > 0 && <span className="text-muted">+</span>}
              <span className="flex items-center gap-1">
                <span className="font-semibold">{count}</span>
                <span className="text-muted">×</span>
                <SetIcon setKey={key} className="size-5 rounded-[6px] text-[10px]" />
                {setName(key)}
              </span>
            </Fragment>
          ))}
        </p>
      )}
    </EditRow>
  )
}

/** The main stats a slot may have; DMG of elements not the character's own only once asked for. */
function MainsRow({
  slot,
  build,
  characterKey,
  onChange,
}: PartProps & { slot: MainSlot; characterKey: string }) {
  const [everyOne, setEveryOne] = useState(false)
  const picked = build.mains[slot]
  const own = elementOf(characterKey)
  const others = ELEMENTS.filter(element => element !== own).map(element => `${element}_dmg_`)
  const shown = MAIN_OPTIONS[slot].filter(
    stat => everyOne || picked.includes(stat) || !others.includes(stat),
  )
  const set = (stats: string[]) => onChange({ ...build, mains: { ...build.mains, [slot]: stats } })
  return (
    <EditRow label={text.game.slots[slot]}>
      <FilterChip size="s" pressed={picked.length === 0} onPress={() => set([])}>
        {t.anyMain}
      </FilterChip>
      {shown.map(stat => {
        const pressed = picked.includes(stat)
        return (
          <FilterChip
            key={stat}
            size="s"
            pressed={pressed}
            onPress={() => set(pressed ? picked.filter(each => each !== stat) : [...picked, stat])}
          >
            {statName(stat)}
          </FilterChip>
        )
      })}
      {shown.length < MAIN_OPTIONS[slot].length && (
        <Button
          variant="ghost"
          className="btn-s text-muted hover:text-foreground"
          onPress={() => setEveryOne(true)}
        >
          {t.otherElements}
        </Button>
      )}
    </EditRow>
  )
}
