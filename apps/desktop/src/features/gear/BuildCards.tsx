// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Plus } from "lucide-react"
import { Tip } from "@/components/Tip"
import type { GearBuild } from "@/domain/gear"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { buildName, setsName } from "./names"
import { SetIcon } from "./SetIcon"

const t = text.gear.builds
/** The sets a card shows the icons of before it counts the rest. */
const SHOWN = 3
const CARD =
  "flex min-h-[52px] cursor-pointer items-center gap-2.5 rounded-[12px] border px-3 py-1.5 text-left transition-colors duration-200 hover:border-(--field-hover) focus-visible:outline-2 focus-visible:outline-(--focus) focus-visible:outline-offset-2 motion-reduce:transition-none"

type Props = {
  builds: readonly GearBuild[]
  /** The id of the one in use. */
  used: string
  onPick: (id: string) => void
  onAdd: () => void
}

/** A character's builds in a row: the one pressed is in use, and changed below. */
export function BuildCards({ builds, used, onPick, onAdd }: Props) {
  return (
    <ul aria-label={t.list} className="flex flex-wrap gap-2">
      {builds.map((build, index) => {
        const name = buildName(build)
        const sets = [...new Set(build.sets)]
        const isUsed = build.id === used
        const states = [isUsed && t.inUse, index === 0 && text.gear.defaultBuild]
        return (
          <li key={build.id}>
            <button
              type="button"
              aria-pressed={isUsed}
              onClick={() => onPick(build.id)}
              className={cn(
                CARD,
                "min-w-[132px]",
                isUsed
                  ? "border-(--accent) bg-(--accent-soft)"
                  : "border-border bg-surface-secondary",
              )}
            >
              {sets.length > 0 && (
                <Tip content={setsName(build)} className="flex flex-none items-center gap-1">
                  <span className="-space-x-2 flex">
                    {sets.slice(0, SHOWN).map(key => (
                      <SetIcon
                        key={key}
                        setKey={key}
                        className="size-8 rounded-[8px] border border-border text-[12px]"
                      />
                    ))}
                  </span>
                  {sets.length > SHOWN && (
                    <span className="tabular text-[12px] text-muted">+{sets.length - SHOWN}</span>
                  )}
                </Tip>
              )}
              <span className="flex min-w-0 flex-col">
                <Tip
                  whenCut
                  content={name}
                  className="max-w-[180px] truncate font-semibold text-[13px]"
                >
                  {name}
                </Tip>
                <span className="text-[12px] text-muted">
                  {states.filter(Boolean).join(" \u00b7 ") || t.use}
                </span>
              </span>
            </button>
          </li>
        )
      })}
      <li>
        <button
          type="button"
          onClick={onAdd}
          className={cn(
            CARD,
            "border-(--field-border) border-dashed text-[13px] text-muted hover:text-foreground",
          )}
        >
          <Plus aria-hidden size={14} />
          {t.add}
        </button>
      </li>
    </ul>
  )
}
