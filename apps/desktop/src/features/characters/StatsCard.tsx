// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { CardHeader } from "@/components/CardHeader"
import { EmptyLine } from "@/components/EmptyState"
import { Panel } from "@/components/Panel"
import type { Artifact, Character, Weapon } from "@/domain/good"
import { characterData, statName } from "@/domain/names"
import { characterStats, type Gains } from "@/domain/stats"
import { text } from "@/i18n"
import { statRows } from "./detail"

const t = text.characterDetail

type Props = {
  character: Character
  weapon?: Weapon
  artifacts: readonly Artifact[]
  /** What quests gave the Traveler. */
  gains?: Gains
}

/** The panel stats worked out from game data, in two columns when there is room. */
export function StatsCard({ character, weapon, artifacts, gains }: Props) {
  const stats = characterStats(character, weapon, artifacts, gains)
  const rows = stats && statRows(stats, characterData(character.key).element)
  return (
    <Panel aria-label={t.stats} className="gap-1 px-4 py-4">
      <CardHeader title={t.stats}>
        {rows && <span className="text-[12px] text-muted">{t.statsHint}</span>}
      </CardHeader>
      {rows ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-x-4">
          {rows.map(row => (
            <div
              key={row.key}
              className="flex items-baseline gap-1.5 border-(--separator) border-b py-1.75 text-[13px]"
            >
              <span className="min-w-0 flex-1 text-muted">{statName(row.key)}</span>
              <span className="tabular font-semibold">{row.total}</span>
              <span className="tabular min-w-21 text-right text-[12px] text-muted">
                {row.base}
                {row.bonus !== undefined && (
                  <span className="ml-1 text-(--accent-text)">{t.statBonus(row.bonus)}</span>
                )}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <EmptyLine className="px-0">{t.noStats}</EmptyLine>
      )}
    </Panel>
  )
}
