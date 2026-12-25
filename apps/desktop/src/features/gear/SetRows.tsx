// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { TickBox } from "@/components/CheckboxField"
import { SetEffectTooltip } from "@/components/SetEffectTooltip"
import { tagClass } from "@/components/Tag"
import { Tip } from "@/components/Tip"
import { setEffects } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatNumber } from "@/lib/format"
import { setName } from "./names"
import { SetIcon } from "./SetIcon"

const t = text.gear.builds
/** A group's heading in the set picker's list. */
export const HEADING = "flex items-center gap-2 px-2 pt-2 pb-1 font-normal text-[12px] text-muted"
// A label that ticks is `relative` to keep its hidden checkbox in it: placed by the popover, the
// checkbox would not scroll with the list, and focusing it would scroll the whole window to it.
const ROW =
  "group relative cursor-pointer select-none rounded-[6px] px-2 transition-colors duration-150 hover:bg-default has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-(--focus) has-[:focus-visible]:-outline-offset-2 motion-reduce:transition-none"

export type Ticks = {
  isPicked: (key: string) => boolean
  toggle: (sets: readonly string[]) => void
}

/** A group's heading that ticks the sets listed under it. */
export function GroupTick({
  name,
  sets,
  isPicked,
  toggle,
}: Ticks & { name: string; sets: readonly string[] }) {
  const ticked = sets.filter(isPicked).length
  const all = ticked === sets.length
  return (
    <label
      className={cn(
        HEADING,
        "group relative w-fit cursor-pointer select-none rounded-[6px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-(--focus) has-[:focus-visible]:-outline-offset-2",
      )}
    >
      <input
        type="checkbox"
        checked={all}
        ref={input => {
          if (input) input.indeterminate = ticked > 0 && !all
        }}
        onChange={() => toggle(sets)}
        className="sr-only"
      />
      <TickBox checked={all} mixed={ticked > 0} />
      {name}
      <span className="tabular">
        {ticked}/{sets.length}
      </span>
    </label>
  )
}

type RowProps = Ticks & {
  setKey: string
  /** How many pieces of a set the build wears; a set with fewer in the bag is dimmed. */
  pieces: 4 | 2
  /** The pieces of each set in the bag. */
  owned: ReadonlyMap<string, number>
}

/** How many pieces of a set are in the bag, at the end of its row. */
function Owned({ count }: { count: number }) {
  return (
    <Tip
      content={t.owned(formatNumber(count))}
      className="tabular flex-none text-[12px] text-muted"
    >
      {formatNumber(count)}
    </Tip>
  )
}

/** A set with its effects in full; the one four pieces give is what the build is for. */
export function WideRow({ setKey, pieces, owned, isPicked, toggle }: RowProps) {
  const count = owned.get(setKey) ?? 0
  const checked = isPicked(setKey)
  return (
    <li>
      <label
        className={cn(
          ROW,
          "grid grid-cols-[16px_36px_minmax(0,1fr)] items-start gap-x-2.5 py-1.5",
          count < pieces && "opacity-45",
        )}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={() => toggle([setKey])}
          className="sr-only"
        />
        <TickBox checked={checked} className="mt-2.5" />
        <SetIcon setKey={setKey} className="size-9 rounded-[8px] text-[13px]" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate">{setName(setKey)}</span>
            <Owned count={count} />
          </span>
          <SetEffectTooltip setKey={setKey} className="min-w-0 cursor-pointer flex-col gap-0.5">
            {setEffects(setKey).map(effect => (
              <span key={effect.need} className="flex gap-1.5 text-[12px] text-muted leading-4">
                <span
                  className={cn(
                    tagClass({ tone: effect.need === pieces ? "accent" : "default", small: true }),
                    "tabular mt-px font-semibold",
                  )}
                >
                  {effect.need}
                </span>
                <span className="line-clamp-2 min-w-0">{effect.text}</span>
              </span>
            ))}
          </SetEffectTooltip>
        </span>
      </label>
    </li>
  )
}

/** A set in half the width, its effects only on hovering it. */
export function Cell({ setKey, pieces, owned, isPicked, toggle }: RowProps) {
  const count = owned.get(setKey) ?? 0
  const checked = isPicked(setKey)
  return (
    <li className="min-w-0">
      <label className={cn(ROW, "flex h-8 items-center gap-2", count < pieces && "opacity-45")}>
        <input
          type="checkbox"
          checked={checked}
          onChange={() => toggle([setKey])}
          className="sr-only"
        />
        <TickBox checked={checked} />
        <SetEffectTooltip
          setKey={setKey}
          className="min-w-0 flex-1 cursor-pointer items-center gap-2"
        >
          <SetIcon setKey={setKey} className="size-6 rounded-[6px] text-[11px]" />
          <span className="min-w-0 flex-1 truncate">{setName(setKey)}</span>
        </SetEffectTooltip>
        <Owned count={count} />
      </label>
    </li>
  )
}
