// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { cn } from "@/lib/cn"

type Props = {
  checked: boolean
  label: string
  onChange: (checked: boolean) => void
  /** 36 high in a toolbar; "s" is 28, for a card's header. */
  size?: "md" | "s"
}

/**
 * A checkbox in a bordered field as tall as the toolbar's selects, as the
 * toolbars' "only unequipped": the field takes the accent when checked. The
 * native input is only visually hidden, so it still reads and works as one.
 */
export function CheckboxField({ checked, label, onChange, size = "md" }: Props) {
  return (
    <label
      className={cn(
        "group relative flex cursor-pointer select-none items-center gap-2 rounded-[8px] border pr-3 pl-2.5 text-[13px] transition-colors duration-150 ease-(--ease-out-soft) has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-(--focus) has-[:focus-visible]:outline-offset-2 motion-reduce:transition-none",
        size === "s" ? "h-7" : "h-9",
        checked
          ? "border-accent bg-(--accent-soft)"
          : "border-(--field-border) bg-(--field-background)",
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={e => onChange(e.currentTarget.checked)}
        className="sr-only"
      />
      <TickBox checked={checked} />
      {label}
    </label>
  )
}

type TickBoxProps = {
  checked: boolean
  /** Filled with a bar in place of the tick: some of what it stands for are ticked. */
  mixed?: boolean
  className?: string
}

/** The box and its tick, drawn only: the control it belongs to is the input beside it. */
export function TickBox({ checked, mixed = false, className }: TickBoxProps) {
  const filled = checked || mixed
  return (
    <span
      aria-hidden
      data-checked={filled || undefined}
      className={cn(
        "mg-tick size-4 flex-none rounded-[6px] border-[1.5px] text-accent-foreground transition-colors duration-300 ease-(--mg-ease-fill) motion-reduce:transition-none",
        filled ? "border-accent" : "border-muted group-hover:border-foreground",
        className,
      )}
    >
      <TickMark bar={mixed && !checked} className="size-[11px] [stroke-width:3.5]" />
    </span>
  )
}

/**
 * The tick inside an mg-tick box, or a bar in its place, drawn when the box has data-checked. A
 * path of its own, since drawing it needs pathLength.
 */
export function TickMark({ bar = false, className }: { bar?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("mg-tick-mark", className)}>
      <path pathLength={1} d={bar ? "M5 12h14" : "m4 12 5 5L20 6"} />
    </svg>
  )
}
