// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import type { ReactNode } from "react"
import { Tip } from "@/components/Tip"
import type { Reading } from "@/domain/gearJudge"
import type { SoloGear } from "@/domain/gearSolo"
import { changeBy, groupOf, mendsRecharge } from "@/domain/gearTeam"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { changeText, kindName, toneOf } from "./changes"
import { entryName } from "./names"
import { rechargeChange } from "./Readings"

const t = text.gear.solo

type Props = {
  solo: SoloGear
  /** The slots whose piece would change, and those whose piece the player tries. */
  swaps: number
  own?: number
  onRestore?: () => void
}

/** What the pieces suggested, or those tried, come to, in one line. */
export function SoloVerdict({ solo, swaps, own = 0, onRestore }: Props) {
  const { member, tried, lent } = solo
  const { now, kept, erFloor } = member
  const group = groupOf(member)
  const next = tried?.next ?? member.next ?? now
  const entry = entryName(next.title ?? next.entry)
  if (tried) {
    return (
      <Line>
        {swaps === 0 ? <Main>{t.same}</Main> : <Change now={now} next={next} />}
        <span>{entry}</span>
        <span className="text-muted">{t.own(swaps, own)}</span>
        <Button variant="tertiary" className="btn-s" onPress={onRestore}>
          {t.restore}
        </Button>
      </Line>
    )
  }
  if (kept) {
    return (
      <Line>
        <Main>{t.kept}</Main>
        <span>{entry}</span>
      </Line>
    )
  }
  if (member.closest) {
    return (
      <Line>
        <Main tone="text-(--warn)">{text.gear.team.noMatch}</Main>
        <span>{entry}</span>
      </Line>
    )
  }
  if (group === "stay") {
    return (
      <Line>
        <Main>{text.gear.team.same}</Main>
        <span className="text-muted">{t.comparedBy(entry)}</span>
        {lent !== undefined && (
          <Tip content={t.lentTip} className="tabular text-(--ok)">
            {t.lent(changeText(next.kind, lent))}
          </Tip>
        )}
      </Line>
    )
  }
  return (
    <Line>
      {mendsRecharge(now, next) && (
        <Main>{text.gear.pieces.recharge(rechargeChange(now, next, erFloor))}</Main>
      )}
      <Change now={now} next={next} small={mendsRecharge(now, next)} />
      <span>{entry}</span>
      <span className="text-muted">{t.swaps(swaps)}</span>
    </Line>
  )
}

const Line = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-7 flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">{children}</div>
)

function Main({ tone, children }: { tone?: string; children: ReactNode }) {
  return <strong className={cn("tabular font-semibold text-[20px]", tone)}>{children}</strong>
}

/** How much more or less the number is; `small` after what matters more. */
function Change({ now, next, small }: { now: Reading; next: Reading; small?: boolean }) {
  const by = changeBy(now, next)
  if (by === undefined) return null
  const label = `${kindName(next.kind)} ${changeText(next.kind, by)}`
  return small ? (
    <span className={cn("tabular font-semibold", toneOf(by))}>{label}</span>
  ) : (
    <Main tone={toneOf(by)}>{label}</Main>
  )
}
