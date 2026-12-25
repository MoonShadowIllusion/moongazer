// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { formatStat } from "@/domain/builds"
import type { Artifact } from "@/domain/good"
import { statName, statShort } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"

/** A piece's substats two a line, those not active yet in gray; `short` names them briefly. */
export function ArtifactSubstats({
  artifact,
  short = false,
}: {
  artifact: Artifact
  short?: boolean
}) {
  const lines = [
    ...artifact.substats.map(substat => ({ substat, pending: false })),
    ...artifact.unactivatedSubstats.map(substat => ({ substat, pending: true })),
  ]
  return (
    <span className="grid w-full grid-cols-2 gap-x-4 gap-y-1 text-[12px]">
      {lines.map(({ substat, pending }) => (
        <span
          key={`${pending}-${substat.key}`}
          className={cn("flex min-w-0 justify-between gap-2", pending && "text-muted")}
        >
          <span className="min-w-0 truncate">
            {short ? statShort(substat.key, true) : statName(substat.key)}
            {pending && text.artifacts.pending}
          </span>
          <span className="tabular flex-none">{formatStat(substat.key, substat.value)}</span>
        </span>
      ))}
    </span>
  )
}
