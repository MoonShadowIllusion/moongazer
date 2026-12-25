// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { GameIcon } from "@/components/GameIcon"
import { iconTone } from "@/components/RarityChip"
import type { Artifact } from "@/domain/good"
import { artifactIcon, characterData, lookup } from "@/domain/names"
import { cn } from "@/lib/cn"

/** A character's round icon. */
export function Face({ characterKey, className }: { characterKey: string; className?: string }) {
  const { name, icon } = characterData(characterKey)
  return (
    <span aria-hidden className="contents">
      <GameIcon
        icon={icon}
        label={name}
        className={cn(
          "flex-none rounded-full border border-border bg-surface-secondary",
          className,
        )}
      />
    </span>
  )
}

/** An artifact's icon on its rarity's color. */
export function PieceIcon({ artifact, className }: { artifact: Artifact; className?: string }) {
  const { setKey, slotKey, rarity } = artifact
  return (
    <span aria-hidden className="contents">
      <GameIcon
        icon={artifactIcon(setKey, slotKey)}
        label={lookup("artifactSets", setKey).name}
        className={cn("flex-none rounded-[12px] text-[16px]", iconTone(rarity), className)}
      />
    </span>
  )
}
