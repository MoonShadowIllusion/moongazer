// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { GameIcon } from "@/components/GameIcon"
import { lookup } from "@/domain/names"
import { cn } from "@/lib/cn"
import { setName } from "./names"

/**
 * An artifact set's icon beside its name or under a tip that names it; the size is the caller's.
 */
export function SetIcon({ setKey, className }: { setKey: string; className: string }) {
  return (
    <span aria-hidden className="contents">
      <GameIcon
        icon={lookup("artifactSets", setKey).icon}
        label={setName(setKey)}
        className={cn("flex-none bg-(--gold-bg) text-(--gold-fg)", className)}
      />
    </span>
  )
}
