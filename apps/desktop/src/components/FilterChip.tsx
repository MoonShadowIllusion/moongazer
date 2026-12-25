// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import type { ReactNode } from "react"
import { cn } from "@/lib/cn"
import { useTip } from "./Tip"

type Props = {
  pressed: boolean
  onPress: () => void
  /** Fill and border (before: classes) and text when pressed; the accent unless given. */
  selected?: string
  /** The name read out and shown on hover, for a chip that holds only an icon. */
  label?: string
  /**
   * 36 high in a toolbar; "sm" is 32, for a dialog, and "s" 28, for a form in a card: many side by
   * side there, so without a border, and with a light fill only when pressed or pointed at.
   */
  size?: "md" | "sm" | "s"
  className?: string
  children: ReactNode
}

/** A rounded toggle in a row of filters, as in the design; its fill and border press in. */
export function FilterChip({
  pressed,
  onPress,
  selected,
  label,
  size = "md",
  className,
  children,
}: Props) {
  const tip = useTip<HTMLButtonElement>(label)
  return (
    <button
      {...tip.props}
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      onClick={onPress}
      className={cn(
        "mg-press flex cursor-pointer items-center gap-1.5 rounded-full border border-transparent transition-colors duration-200 ease-[ease] before:-inset-px focus-visible:outline-2 focus-visible:outline-(--focus) focus-visible:outline-offset-2 motion-reduce:transition-none",
        size === "s"
          ? "before:bg-transparent"
          : "before:border before:border-border before:bg-surface",
        size === "s"
          ? "h-7 px-2.5 text-[12px]"
          : size === "sm"
            ? "h-8 px-3 text-[12px]"
            : "h-9 px-3.5 text-[13px]",
        pressed
          ? cn(
              "font-semibold",
              selected ??
                (size === "s"
                  ? "text-(--accent-text) before:bg-[color-mix(in_srgb,var(--accent-text)_20%,transparent)]"
                  : "text-accent-foreground before:border-accent before:bg-accent"),
            )
          : size === "s"
            ? "text-muted hover:text-foreground hover:before:bg-surface-secondary"
            : "hover:before:bg-default",
        className,
      )}
    >
      {children}
      {tip.bubble}
    </button>
  )
}
