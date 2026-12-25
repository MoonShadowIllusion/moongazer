// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { CircleHelp } from "lucide-react"
import { MarkedText, plainText } from "@/components/MarkedText"
import { Tip } from "@/components/Tip"
import type { Account } from "@/domain/account"
import { materialData } from "@/domain/names"
import { type Plan, type ResinOption, WEEKLY_BOSS_GROUP } from "@/domain/plan"
import {
  itemDays,
  type ResinEstimate,
  type ResinSource,
  resinDays,
  resinStock,
  sourceGroup,
  weeklyDrops,
} from "@/domain/resinEstimate"
import { text } from "@/i18n"
import { ResinAmount } from "./ResinAmount"

const t = text.planner
const r = text.resinPlan

/** Named on hover where a group has more than one. */
const SOURCE_NAMES: Record<ResinSource, string> = {
  book: t.books,
  weapon: t.weaponMaterials,
  worldBoss: r.places.worldBoss,
  weeklyBoss: r.places.weekly,
  exp: r.blossomParts.exp,
  mora: r.blossomParts.mora,
}

/** What the settings can leave out of the estimate. */
export const OPTION_NAMES: Record<ResinOption, string> = {
  mora: SOURCE_NAMES.mora,
  exp: SOURCE_NAMES.exp,
  worldBoss: SOURCE_NAMES.worldBoss,
  domain: t.resin.domain,
}

/** The resin items the days leave out, as the player may keep them. */
const KEPT = ["FragileResin", "TransientResin"]

/** How the estimate is worked out and what it leaves out, a line each. */
function howLines(
  account: Account,
  { convert, resinSkips = [] }: Pick<Plan, "convert" | "resinSkips">,
  estimate: ResinEstimate,
) {
  const { how } = t.resin
  const kept = KEPT.map(key => ({ key, count: account.materials.get(key) ?? 0 })).filter(
    item => item.count > 0,
  )
  const lines = [how.drops(account.player?.wl), how.days]
  if (!convert?.includes("weekly") && estimate.rows.some(row => row.source === "weeklyBoss")) {
    lines.push(...how.weekly(weeklyDrops(account.player?.wl)))
  }
  lines.push(how.excluded, how.ignored, how.cards)
  if (resinSkips.length > 0) {
    lines.push(how.skipped(resinSkips.map(option => OPTION_NAMES[option]).join(t.listSeparator)))
  }
  if (kept.length > 0) {
    const days = itemDays(kept.reduce((sum, item) => sum + item.count, 0))
    const names = kept.map(item => r.item(materialData(item.key).name, item.count))
    lines.push(how.items(names.join(t.listSeparator), String(Math.round(days * 10) / 10)))
  }
  return lines
}

export type ResinTotalProps = {
  account: Account
  plan: Pick<Plan, "convert" | "resinSkips">
  estimate: ResinEstimate
  now: number
}

/**
 * About how much resin and how many days the plan still takes, with how that
 * is worked out on a question mark; nothing when no resin is needed.
 */
export function ResinTotal({ account, plan, estimate, now }: ResinTotalProps) {
  if (estimate.rows.length === 0) return null
  const { days, weeks } = resinDays(estimate, now, resinStock(account, now))
  const how = howLines(account, plan, estimate)
  return (
    <p data-glide className="tabular flex flex-wrap items-baseline gap-x-2">
      <span className="font-semibold text-[16px]">
        <ResinAmount amount={estimate.resin} iconClass="h-5 min-w-5" />
      </span>
      <span className="inline-flex items-center gap-1 text-[12px] text-muted">
        {t.resin.days(days, weeks)}
        <Tip
          content={how.map(line => (
            <span key={plainText(line)}>
              <MarkedText text={line} />
            </span>
          ))}
          className="flex items-center"
          tabIndex={0}
        >
          <CircleHelp aria-label={how.map(plainText).join(" ")} size={13} />
        </Tip>
      </span>
    </p>
  )
}

type GroupProps = { group: string; estimate: ResinEstimate; now: number }

/**
 * The resin and days a summary group's materials take, at the right of its
 * heading: the sources it has added up, and each apart with its runs on hover.
 */
export function GroupResin({ group, estimate, now }: GroupProps) {
  const rows = estimate.rows.filter(row => sourceGroup(row.source) === group)
  if (rows.length === 0) return null
  const daysOf = (resin: number) =>
    resinDays({ ...estimate, resin, weeks: group === WEEKLY_BOSS_GROUP ? estimate.weeks : 0 }, now)
  const resin = rows.reduce((total, row) => total + row.resin, 0)
  const lines = rows.map(row => {
    const { days, weeks } = daysOf(row.resin)
    return (
      <span key={row.source} className="tabular flex flex-wrap gap-x-2">
        {rows.length > 1 && <span>{SOURCE_NAMES[row.source]}</span>}
        <span>{t.resin.runs(row.runs)}</span>
        <ResinAmount amount={row.resin} />
        <span className="text-muted">{t.resin.days(days, weeks)}</span>
      </span>
    )
  })
  return (
    <Tip
      content={[
        ...lines,
        <span key="note" className="text-muted">
          {t.resin.cardNote}
        </span>,
      ]}
      className="ml-auto flex-none text-[12px] leading-4"
    >
      <ResinAmount amount={resin} days={daysOf(resin).days} />
    </Tip>
  )
}
