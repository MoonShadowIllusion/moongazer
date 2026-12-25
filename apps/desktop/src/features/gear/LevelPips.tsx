// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { upgradesLeft } from "@/domain/artifactValue"
import type { Artifact } from "@/domain/good"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"

/** The most upgrades an artifact has, to +20. */
const UPGRADES = [1, 2, 3, 4, 5]

/** An artifact's level as marks, one for each upgrade, those it had filled. */
export function LevelPips({ artifact }: { artifact: Pick<Artifact, "rarity" | "level"> }) {
  const { level } = artifact
  const had = Math.floor(level / 4)
  return (
    <span
      role="img"
      aria-label={text.artifacts.level(level)}
      className="inline-flex flex-none items-center gap-0.5"
    >
      {UPGRADES.slice(0, had + upgradesLeft(artifact)).map(upgrade => (
        <span
          key={upgrade}
          className={cn(
            "h-2 w-[5px] rounded-[2px]",
            upgrade <= had ? "bg-accent" : "bg-(--field-border)",
          )}
        />
      ))}
    </span>
  )
}
