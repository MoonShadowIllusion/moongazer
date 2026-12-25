// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button, Popover } from "@heroui/react"
import { ChevronDown } from "lucide-react"
import { useMemo, useState } from "react"
import { EmptyLine } from "@/components/EmptyState"
import { SearchBox } from "@/components/SearchBox"
import { Tip } from "@/components/Tip"
import {
  ELEMENTAL,
  REST,
  type SetGroup,
  type SetKind,
  setGroups,
  setKinds,
} from "@/domain/gearSets"
import { statName } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatNumber } from "@/lib/format"
import { setName } from "./names"
import { SetIcon } from "./SetIcon"
import { Cell, GroupTick, HEADING, WideRow } from "./SetRows"

const t = text.gear.builds
/** The sets a closed picker shows the icons of before it counts the rest. */
const SHOWN = 5
/** The kind that lists every set. */
const ALL = "all"

type Props = {
  /** How the sets are worn: four pieces of any one of them, or two each of any two. */
  pieces: 4 | 2
  picked: readonly string[]
  /** The pieces of each set in the bag. */
  owned: ReadonlyMap<string, number>
  onChange: (sets: string[]) => void
}

/**
 * The sets a build picks from, ticked in a list that stays open; closed, their icons and number.
 */
export function SetsPicker(props: Props) {
  const { pieces, picked } = props
  const [open, setOpen] = useState(false)
  const [first, second] = picked
  const pairs = (picked.length * (picked.length - 1)) / 2
  const says =
    first === undefined
      ? undefined
      : second === undefined
        ? { main: setName(first), more: pieces === 2 ? t.restFree : undefined }
        : pieces === 4
          ? { main: t.setCount(picked.length), more: t.anyOne }
          : picked.length === 2
            ? { main: text.gear.twoTwo(setName(first), setName(second)), more: undefined }
            : { main: t.setCount(picked.length), more: t.ways(formatNumber(pairs)) }
  return (
    <Popover isOpen={open} onOpenChange={setOpen}>
      <Button
        variant="ghost"
        className="btn-s btn-own-bg min-w-0 max-w-full gap-1.5 rounded-[8px] border border-(--field-border) bg-(--field-background) pr-2 pl-1 font-normal text-[13px] text-foreground"
      >
        {says ? (
          <>
            <span className="flex flex-none items-center gap-1">
              <span className="-space-x-1.5 flex">
                {picked.slice(0, SHOWN).map(key => (
                  <SetIcon
                    key={key}
                    setKey={key}
                    className="size-[22px] rounded-[6px] text-[10px] ring-(--field-background) ring-2"
                  />
                ))}
              </span>
              {picked.length > SHOWN && (
                <span className="tabular text-[12px] text-muted">+{picked.length - SHOWN}</span>
              )}
            </span>
            <Tip whenCut content={says.main} className="tabular min-w-0 truncate">
              {says.main}
            </Tip>
            {says.more && (
              <span className="tabular flex-none text-[12px] text-muted">{says.more}</span>
            )}
          </>
        ) : (
          <span className="pl-1.5 text-muted">{t.pick}</span>
        )}
        <ChevronDown
          aria-hidden
          className={cn("mg-chev size-3.5 flex-none text-muted", open && "rotate-180")}
        />
      </Button>
      <Popover.Content
        placement="bottom start"
        offset={6}
        className="pop flex w-[680px] max-w-[calc(100vw-32px)] flex-col"
      >
        <Popover.Dialog
          aria-label={t.pick}
          className="flex min-h-0 flex-1 flex-col gap-2 p-3 text-[13px] outline-none"
        >
          <Choices {...props} />
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  )
}

/** A group's name: what two pieces of each of its sets add. */
function groupName({ stat, value = 0 }: SetGroup) {
  if (stat === undefined) return t.otherSets
  return `${statName(stat)} +${formatNumber(value)}${stat.endsWith("_") ? "%" : ""}`
}

/** A kind's name: its one group's, or what its groups have in common. */
function kindName({ id, groups: [group] }: SetKind) {
  if (id === ELEMENTAL) return t.elementSets
  return id === REST || !group ? t.otherSets : groupName(group)
}

function Choices({ pieces, picked, owned, onChange }: Props) {
  const [query, setQuery] = useState("")
  const [kindId, setKindId] = useState(ALL)
  // Those picked as the list opened come first; ticking does not move a row.
  const [pinned] = useState(picked)
  const groups = useMemo(() => setGroups([...owned.keys(), ...picked]), [owned, picked])
  const kinds = useMemo(() => setKinds(groups), [groups])
  const needle = query.trim().toLowerCase()
  const fits = (key: string) => setName(key).toLowerCase().includes(needle)
  const isPicked = (key: string) => picked.includes(key)
  /** Ticks the sets, or unticks them when they all are. */
  const toggle = (sets: readonly string[]) =>
    onChange(
      sets.every(isPicked)
        ? picked.filter(key => !sets.includes(key))
        : [...picked, ...sets.filter(key => !isPicked(key))],
    )
  const row = { pieces, owned, isPicked, toggle }
  const kind = kinds.find(each => each.id === kindId)
  const top = pieces === 4 && !kind ? pinned.filter(fits) : []
  const listed = (kind?.groups ?? groups)
    .map(group => ({ group, sets: group.sets.filter(key => !top.includes(key) && fits(key)) }))
    .filter(({ sets }) => sets.length > 0)
  const count = (among: readonly SetGroup[]) =>
    among.reduce((sum, group) => sum + group.sets.filter(fits).length, 0)
  return (
    <>
      {/* Over the kinds and the list alike: it narrows the list and the kinds' numbers. */}
      <SearchBox value={query} label={t.search} onChange={setQuery} className="w-auto flex-none" />
      {/* One height whatever is listed: placed above its button, a popover that shrank would move
          the kinds. */}
      <div className="flex h-[400px] min-h-0 gap-2">
        <Kinds
          kinds={[
            { id: ALL, name: t.allSets, count: count(groups) },
            ...kinds.map(each => ({
              id: each.id,
              name: kindName(each),
              count: count(each.groups),
            })),
          ]}
          current={kind?.id ?? ALL}
          onPick={setKindId}
        />
        {top.length + listed.length === 0 ? (
          <EmptyLine className="min-w-0 flex-1 self-start">{t.noSet}</EmptyLine>
        ) : (
          // Another kind's list starts at its top.
          <div
            key={kind?.id ?? ALL}
            className="-mr-1 flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto pr-1"
          >
            {top.length > 0 && (
              <>
                <h3 className={HEADING}>
                  {t.picked}
                  <span className="tabular">{picked.length}</span>
                </h3>
                <ul className="flex flex-col">
                  {top.map(key => (
                    <WideRow key={key} setKey={key} {...row} />
                  ))}
                </ul>
              </>
            )}
            {listed.map(({ group, sets }) =>
              pieces === 4 ? (
                <section key={groupName(group)} aria-label={groupName(group)}>
                  <h3 className={HEADING}>
                    {groupName(group)}
                    <span className="tabular">{sets.length}</span>
                  </h3>
                  <ul className="flex flex-col">
                    {sets.map(key => (
                      <WideRow key={key} setKey={key} {...row} />
                    ))}
                  </ul>
                </section>
              ) : (
                <section key={groupName(group)} aria-label={groupName(group)}>
                  <GroupTick
                    name={groupName(group)}
                    sets={sets}
                    isPicked={isPicked}
                    toggle={toggle}
                  />
                  <ul className="grid grid-cols-2 gap-x-2">
                    {sets.map(key => (
                      <Cell key={key} setKey={key} {...row} />
                    ))}
                  </ul>
                </section>
              ),
            )}
          </div>
        )}
      </div>
    </>
  )
}

type KindsProps = {
  kinds: readonly { id: string; name: string; count: number }[]
  current: string
  onPick: (id: string) => void
}

/**
 * The kinds of sets down the side, each with how many sets it has; the list shows those of the
 * one picked.
 */
function Kinds({ kinds, current, onPick }: KindsProps) {
  return (
    <fieldset
      aria-label={t.kinds}
      className="flex min-w-0 max-w-[220px] flex-none flex-col overflow-y-auto border-border border-r pr-2"
    >
      {kinds.map(({ id, name, count }) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === current}
          onClick={() => onPick(id)}
          className={cn(
            "flex h-7 w-full flex-none cursor-pointer items-center gap-2 rounded-[6px] px-2 text-left transition-colors duration-150 hover:bg-default focus-visible:outline-2 focus-visible:outline-(--focus) focus-visible:-outline-offset-2 motion-reduce:transition-none",
            id === current && "bg-(--accent-soft) hover:bg-(--accent-soft)",
          )}
        >
          <Tip whenCut content={name} className="min-w-0 flex-1 truncate">
            {name}
          </Tip>
          <span className="tabular min-w-[2ch] flex-none text-right text-[12px] text-muted">
            {count}
          </span>
        </button>
      ))}
    </fieldset>
  )
}
