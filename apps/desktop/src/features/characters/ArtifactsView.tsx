// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { CardHeader } from "@/components/CardHeader"
import { Panel } from "@/components/Panel"
import { type ArtifactMarks, weightedStats } from "@/domain/artifactMark"
import type { Artifact } from "@/domain/good"
import { statName } from "@/domain/names"
import { rollHistory } from "@/domain/rolls"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { ArtifactsCard } from "./ArtifactsCard"
import { bySlot } from "./artifacts"

const t = text.characterDetail

type Props = { characterKey: string; artifacts: Artifact[]; marks: ArtifactMarks | undefined }

/** The artifacts tab: the pieces with their rolls and scores, beside the rolls counted by stat. */
export function ArtifactsView({ characterKey, artifacts, marks }: Props) {
  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="flex min-w-0 flex-[1.5_1_480px] flex-col gap-4">
        <ArtifactsCard artifacts={artifacts} marks={marks} />
      </div>
      {marks && artifacts.length > 0 && (
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
          <RollsCard characterKey={characterKey} marks={marks} pieces={bySlot(artifacts)} />
        </div>
      )}
    </div>
  )
}

/** HP, ATK and DEF as percentages are named as the flat ones; they get a % to tell them apart. */
function rowName(key: string) {
  return key === "hp_" || key === "atk_" || key === "def_" ? `${statName(key)}%` : statName(key)
}

/** `rolls` is undefined for a stat only a main stat can be. */
type Row = { key: string; weight: number; rolls?: Rolls }
type Rolls = { count: number; estimated: boolean; effective: number }

const MAIN_ONLY = /_dmg_$|^heal_$/

/** Every stat that counts or was rolled, with its rolls over the pieces, the heaviest first. */
function rollRows(characterKey: string, marks: ArtifactMarks, pieces: readonly Artifact[]) {
  const rows = new Map<string, Row>()
  for (const { key, weight } of weightedStats(marks.rules, characterKey)) {
    const rolls = { count: 0, estimated: false, effective: 0 }
    rows.set(key, MAIN_ONLY.test(key) ? { key, weight } : { key, weight, rolls })
  }
  for (const piece of pieces) {
    const history = rollHistory(piece)
    const mark = marks.pieces.find(mark => mark.slotKey === piece.slotKey)
    mark?.substats.forEach(({ key, weight, rolls, effective }, index) => {
      const exact = history?.[index]?.length
      const before = rows.get(key)?.rolls
      rows.set(key, {
        key,
        weight,
        rolls: {
          count: (before?.count ?? 0) + (exact ?? rolls),
          estimated: (before?.estimated ?? false) || exact === undefined,
          effective: (before?.effective ?? 0) + effective,
        },
      })
    })
  }
  return [...rows.values()].sort(
    (a, b) => b.weight - a.weight || (b.rolls?.count ?? 0) - (a.rolls?.count ?? 0),
  )
}

type CardProps = { characterKey: string; marks: ArtifactMarks; pieces: readonly Artifact[] }

function RollsCard({ characterKey, marks, pieces }: CardProps) {
  const rows = rollRows(characterKey, marks, pieces)
  const rolled = rows.flatMap(row => row.rolls ?? [])
  const total: Rolls = {
    count: rolled.reduce((sum, rolls) => sum + rolls.count, 0),
    estimated: rolled.some(rolls => rolls.estimated),
    effective: rolled.reduce((sum, rolls) => sum + rolls.effective, 0),
  }
  return (
    <Panel aria-label={t.rollsTitle} className="gap-2 px-4 py-4">
      <CardHeader title={t.rollsTitle} />
      <table className="w-full text-[12px]">
        <thead>
          <tr className="text-muted">
            <th className="py-1 text-left font-normal">{t.rollsStat}</th>
            <th className="py-1 text-right font-normal">{t.rollsWeight}</th>
            <th className="py-1 text-right font-normal">{t.rollsCount}</th>
            <th className="py-1 text-right font-normal">{t.rollsEffective}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ key, weight, rolls }) => (
            <tr
              key={key}
              className={cn("border-(--separator) border-t", weight === 0 && "opacity-60")}
            >
              <td className="py-1.5">{rowName(key)}</td>
              <td className="tabular py-1.5 text-right">{Math.round(weight)}</td>
              <RollCells rolls={rolls} />
            </tr>
          ))}
          <tr className="border-(--separator) border-t font-semibold">
            <td colSpan={2} className="py-1.5">
              {t.rollsTotal}
            </td>
            <RollCells rolls={total} />
          </tr>
        </tbody>
      </table>
      <p className="text-[12px] text-muted">{t.rollsNote}</p>
      <p className="text-[12px] text-muted">{t.markSource}</p>
    </Panel>
  )
}

function RollCells({ rolls }: { rolls: Rolls | undefined }) {
  if (!rolls) {
    return (
      <td colSpan={2} className="py-1.5 text-right text-muted">
        {t.rollsMainOnly}
      </td>
    )
  }
  return (
    <>
      <td className="tabular py-1.5 text-right">
        {rolls.estimated ? `≈${rolls.count.toFixed(1)}` : rolls.count}
      </td>
      <td className="tabular py-1.5 text-right font-semibold text-(--accent-text)">
        {rolls.effective.toFixed(1)}
      </td>
    </>
  )
}
