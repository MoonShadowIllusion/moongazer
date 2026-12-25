// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { cn } from "@/lib/cn"
import { chanceText } from "./values"

const RADIUS = 14
const ROUND = 2 * Math.PI * RADIUS

type Props = {
  chance: number
  /** Gray, for a chance that does not count. */
  isLow?: boolean
  /** 16 px without the number, for a line of text; 34 px with it otherwise. */
  isSmall?: boolean
}

/** A chance as a ring that fills up clockwise. */
export function ChanceRing({ chance, isLow = false, isSmall = false }: Props) {
  const says = chanceText(chance)
  return (
    <svg
      viewBox="0 0 36 36"
      role="img"
      aria-label={says}
      className={cn(
        "flex-none fill-none",
        isSmall ? "size-4 [stroke-width:6]" : "size-[34px] [stroke-width:3]",
        isLow ? "text-muted" : "text-(--ok)",
      )}
    >
      <circle cx="18" cy="18" r={RADIUS} className="stroke-(--field-border)" />
      {chance > 0 && (
        <circle
          cx="18"
          cy="18"
          r={RADIUS}
          stroke="currentColor"
          strokeDasharray={`${(ROUND * chance).toFixed(1)} ${ROUND.toFixed(1)}`}
          transform="rotate(-90 18 18)"
        />
      )}
      {!isSmall && (
        <text
          x="18"
          y="21.5"
          textAnchor="middle"
          stroke="none"
          className={cn(
            "tabular text-[10px]",
            isLow ? "fill-(--muted)" : "fill-(--foreground) font-semibold",
          )}
        >
          {says.replace("%", "")}
        </text>
      )}
    </svg>
  )
}
