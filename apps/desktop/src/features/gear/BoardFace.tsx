// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { iconTone } from "@/components/RarityChip"
import { characterData } from "@/domain/names"
import { cn } from "@/lib/cn"
import { Face } from "./Face"

/** Two faces fit a column side by side in the narrowest window. */
const FACE = "size-9 rounded-[8px] text-[13px] min-[1180px]:size-10 min-[1180px]:text-[14px]"

type Props = {
  characterKey: string
  /** None for a character the account does not have. */
  constellation: number | undefined
  className?: string
}

/** A face of the board: on its rarity's color with its constellation, or gray when not owned. */
export function BoardFace({ characterKey, constellation, className }: Props) {
  const owned = constellation !== undefined
  return (
    <span className={cn("relative flex", className)}>
      <Face
        characterKey={characterKey}
        className={cn(
          FACE,
          owned
            ? iconTone(characterData(characterKey).rarity)
            : "border-(--field-border) border-dashed opacity-60 grayscale",
        )}
      />
      {owned && constellation > 0 && (
        <span
          aria-hidden
          className="tabular absolute right-0 bottom-0 min-w-3.5 rounded-tl-[6px] rounded-br-[8px] bg-overlay px-1 text-center font-semibold text-[10px] text-foreground leading-[14px]"
        >
          {constellation}
        </span>
      )}
    </span>
  )
}
