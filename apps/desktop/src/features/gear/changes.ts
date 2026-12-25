// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { BY_WEIGHTS, buildNeed, type GearBuild, wearsSets } from "@/domain/gear"
import type { Reading } from "@/domain/gearJudge"
import { lowers, type MemberGear } from "@/domain/gearTeam"
import { text } from "@/i18n"

/** A change this small rounds to nothing. */
export const SOME = 0.05

export const kindName = (kind: Reading["kind"]) => text.gear.team.kinds[kind]

/** The size of a change as changeBy has it: "11.2%", or "3.2" for points. */
export const sizeText = (kind: Reading["kind"], by: number) =>
  `${Math.abs(by).toFixed(1)}${kind === BY_WEIGHTS ? "" : "%"}`

/** The same signed, as in "+8.3%"; one that rounds to nothing has no sign. */
export const changeText = (kind: Reading["kind"], by: number) =>
  `${Math.abs(by) < SOME ? "" : by > 0 ? "+" : "\u2212"}${sizeText(kind, by)}`

/** The color of a change; none for one that rounds to nothing. */
export const toneOf = (by: number) =>
  by >= SOME ? "text-(--ok)" : by <= -SOME ? "text-(--warn)" : undefined

/** Whether what a character wears has the sets of its build; true for no build. */
const hasSets = ({ worn, by }: MemberGear, builds: readonly GearBuild[]) => {
  const build = builds.find(({ id }) => id === by)
  return (
    !build ||
    wearsSets(
      worn.map(({ artifact }) => artifact),
      buildNeed(build),
    )
  )
}

/**
 * What a lower number buys: the pinned pieces, the build's sets, the Energy Recharge missing, a range,
 * or main stats.
 */
export type Price = "pins" | "sets" | "recharge" | "limits" | "mains"

/** Why the pieces suggested lower a character's number; none when they do not. */
export function priceOf(member: MemberGear, builds: readonly GearBuild[]): Price | undefined {
  if (!lowers(member)) return undefined
  const { now, pinned, unadvised } = member
  if (!unadvised && lowers({ now, next: pinned })) return "pins"
  if (!hasSets(member, builds)) return "sets"
  if (now.short > 1e-6) return "recharge"
  return now.outside > 0 ? "limits" : "mains"
}
