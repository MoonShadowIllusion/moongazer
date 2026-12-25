// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import type { ReactNode } from "react"
import { arrowPick } from "@/lib/arrowPick"
import { cn } from "@/lib/cn"
import { useSelectionBox } from "@/lib/useSelectionBox"

type Props<T extends string> = {
  /** The group's name read out. */
  label: string
  value: T
  options: readonly { value: T; label: ReactNode }[]
  /** `from` is the picked button's bounding box. */
  onPick: (value: T, from: DOMRect) => void
  disabled?: boolean
  /** Its outer height: 36, or "s" for 28, for a form in a card. */
  size?: "md" | "s"
  className?: string
} & (
  | { mode?: "radio" }
  /**
   * Tabs that switch the content below: each panel is a role="tabpanel" with
   * the panel id and aria-labelledby the tab id that tabIds gives.
   */
  | { mode: "tab"; idBase: string }
)

/** The ids of a tab and its panel in a Segmented of mode "tab". */
export function tabIds(idBase: string, value: string) {
  return { tab: `${idBase}-tab-${value}`, panel: `${idBase}-panel-${value}` }
}

/**
 * A few options side by side in one field; a raised block slides to the
 * picked one. A setting's choice by default, or tabs.
 */
export function Segmented<T extends string>(props: Props<T>) {
  const { label, value, options, onPick, disabled, size, className } = props
  const picked = options.findIndex(option => option.value === value)
  const { group, box } = useSelectionBox<HTMLDivElement>(
    picked,
    options.map(option => option.value).join("\n"),
  )
  const tabs = props.mode === "tab" ? props.idBase : undefined
  return (
    // biome-ignore lint/a11y/useAriaPropsSupportedByRole: radiogroup and tablist take a label; Biome reads a role written as a condition as none
    <div
      ref={group}
      role={tabs === undefined ? "radiogroup" : "tablist"}
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={cn(
        "mg-segments relative flex flex-none gap-0.5 rounded-[8px] bg-surface-secondary p-0.5",
        disabled && "opacity-50",
        className,
      )}
    >
      {options.map((option, index) => {
        const on = option.value === value
        const ids = tabs === undefined ? undefined : tabIds(tabs, option.value)
        return (
          // biome-ignore lint/a11y/useAriaPropsSupportedByRole: a tab takes aria-selected and a radio aria-checked; Biome reads a role written as a condition as none
          <button
            key={option.value}
            data-item
            data-picked={on || undefined}
            type="button"
            disabled={disabled}
            role={ids ? "tab" : "radio"}
            id={ids?.tab}
            aria-controls={ids?.panel}
            aria-selected={ids ? on : undefined}
            aria-checked={ids ? undefined : on}
            tabIndex={on || (picked < 0 && index === 0) ? 0 : -1}
            onKeyDown={arrowPick}
            onClick={e => onPick(option.value, e.currentTarget.getBoundingClientRect())}
            className={cn(
              "relative cursor-pointer rounded-[6px] transition-colors duration-200 ease-[ease] disabled:cursor-default focus-visible:outline-2 focus-visible:outline-(--focus) focus-visible:-outline-offset-2 motion-reduce:transition-none",
              size === "s" ? "h-6 px-2.5 text-[12px]" : "h-8 px-3 text-[13px]",
              on ? "font-semibold text-foreground" : "text-muted enabled:hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        )
      })}
      {box && (
        <span
          aria-hidden
          className="mg-selection absolute inset-y-0.5 left-0 rounded-[6px] bg-(--segment) shadow-(--seg-shadow)"
          style={{ width: box.width, translate: `${box.x}px 0` }}
        />
      )}
    </div>
  )
}
