// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import {
  CURRENT,
  type GearBuild,
  LIMIT_STATS,
  type Limit,
  type LimitStat,
  type Limits,
} from "@/domain/gear"
import type { Reading } from "@/domain/gearJudge"
import type { MemberGear } from "@/domain/gearTeam"
import { text } from "@/i18n"
import { amountText, buildName, isPercent, limitShort, setsName } from "./names"

const t = text.gear.team
const isBelow = (value: number, min: Limit["min"]) => !!min && value < min - 1e-6
const isAbove = (value: number, max: Limit["max"]) => max !== undefined && value > max + 1e-6
/** Without decimals, and never as if it were inside a range it is outside of. */
export function whole(stat: LimitStat, value: number, { min, max }: Limit = {}) {
  const near = isPercent(stat) ? Math.floor(value + 1e-6) : Math.round(value)
  if (min && isBelow(value, min)) return amountText(stat, Math.min(near, min - 1))
  if (max && isAbove(value, max)) return amountText(stat, Math.max(near, max + 1))
  return amountText(stat, near)
}

/** The Energy Recharge before and after: "113% → 123%". */
export const rechargeChange = (now: Reading, next: Reading, min: number | undefined) =>
  [now, next].map(({ stats }) => whole("enerRech_", stats.enerRech_, { min })).join(" \u2192 ")

/** What keeps a character from the build asked for: its set out of reach, or its ranges. */
export function MatchNotes({
  member,
  builds,
}: {
  member: MemberGear
  builds: readonly GearBuild[]
}) {
  const { character, by, short, closest, kept, limits, blocked = false, pinned } = member
  // The rest stays where a pinned piece is put on.
  const rest = pinned !== undefined
  // Another build only stands in for the first one.
  const [first] = builds
  const instead = builds.find(({ id }) => id === by)
  return (
    <>
      {short && (
        <p className="text-[12px] text-(--warn)">
          {instead && first
            ? t.shortOther(setsName(first), buildName(instead), blocked)
            : by === CURRENT
              ? t.shortKept(blocked, rest)
              : t.short(blocked)}
        </p>
      )}
      {closest && !kept && (
        <NoMatchLine
          closest={closest}
          limits={limits}
          characterKey={character.key}
          says={found => t.noMatchLine(found, blocked, rest)}
        />
      )}
    </>
  )
}

/** That no pieces are inside the ranges the player set, and where the closest ones are outside. */
function NoMatchLine({
  closest,
  limits = {},
  characterKey,
  says,
}: {
  closest: Reading
  limits?: Limits
  characterKey: string
  /** The line, for where the closest ones are outside. */
  says: (outside: readonly string[]) => string
}) {
  const outside = LIMIT_STATS.flatMap(stat => {
    const limit = limits[stat] ?? {}
    const { min, max } = limit
    const value = closest.stats[stat]
    const name = limitShort(stat, characterKey)
    if (min && isBelow(value, min)) {
      return [t.belowMin(name, whole(stat, value, limit), amountText(stat, min))]
    }
    if (max && isAbove(value, max)) {
      return [t.aboveMax(name, whole(stat, value, limit), amountText(stat, max))]
    }
    return []
  })
  return <p className="text-[12px] text-(--warn)">{says(outside)}</p>
}
