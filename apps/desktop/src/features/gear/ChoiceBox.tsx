// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { Segmented } from "@/components/Segmented"
import { buildNeed, CURRENT, type GearBuild, piecesOf, wornWay } from "@/domain/gear"
import { changeBy, type Keeping, type MemberGear, mendsRecharge } from "@/domain/gearTeam"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { changeText, kindName, priceOf, SOME, sizeText, toneOf } from "./changes"
import { setsName } from "./names"
import { pickBuild, setKept } from "./picking"
import { rechargeChange, whole } from "./Readings"

const t = text.gear.choice

type Props = { member: MemberGear; builds: readonly GearBuild[] }
type BoxProps = Props & {
  /** What keeping the pieces means here. */
  keptLine: string
  /** Why the number drops, where that is not for the build. */
  reason?: string
  /** Gears the character by the sets it wears; none to have it so everywhere. */
  onKeepSets?: () => void
}

/**
 * Changing the pieces, by what it is for, or keeping them as they are; those already the best can
 * be kept from the characters before it.
 */
export function KeepChoice({ member, builds, isBest }: Props & { isBest?: boolean }) {
  const { character, kept } = member
  const price = priceOf(member, builds)
  const change = price === "recharge" ? t.recharge : price === "sets" ? t.sets : t.other
  return (
    <Segmented
      label={t.label}
      value={kept ? "keep" : "change"}
      options={[
        { value: "change", label: isBest ? t.free : change },
        { value: "keep", label: t.keep },
      ]}
      onPick={value => setKept(character.key, value === "keep")}
    />
  )
}

/**
 * Why the pieces suggested lower the number and by how much, with the choice, and what the sets worn
 * would do instead; none when they do not.
 */
export function ChoiceBox({ keptLine, reason: given, onKeepSets, ...props }: BoxProps) {
  const { character, kept, keeping, erFloor } = props.member
  const reason = kept ? undefined : (given ?? reasonOf(props))
  if (!reason && !kept) return null
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[12px] px-3 py-1.5 text-[13px]",
        reason ? "bg-[color-mix(in_srgb,var(--warn)_14%,transparent)]" : "bg-surface-secondary",
      )}
    >
      <span className="tabular">{reason ?? keptLine}</span>
      <KeepChoice {...props} />
      {reason && keeping && (
        <div className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-2 border-(--separator) border-t pt-1.5">
          <KeepingLine keeping={keeping} erFloor={erFloor} />
          <Button
            variant="tertiary"
            className="btn-s"
            onPress={onKeepSets ?? (() => pickBuild(character.key, CURRENT))}
          >
            {t.keepSets}
          </Button>
        </div>
      )}
    </div>
  )
}

/** What the sets worn come to with better pieces of them. */
function KeepingLine({ keeping, erFloor }: { keeping: Keeping; erFloor?: number }) {
  const { now, next, swaps } = keeping
  const by = changeBy(now, next)
  return (
    <span className="tabular flex flex-wrap items-center gap-x-3">
      {text.gear.by.current}
      {mendsRecharge(now, next) && (
        <strong className="font-semibold">
          {text.gear.pieces.recharge(rechargeChange(now, next, erFloor))}
        </strong>
      )}
      {by !== undefined && (
        <strong className={cn("font-semibold", toneOf(by))}>
          {kindName(next.kind)} {changeText(next.kind, by)}
        </strong>
      )}
      <span className="text-muted">{text.gear.team.change(swaps)}</span>
    </span>
  )
}

function reasonOf({ member, builds }: Props) {
  const { now, next, erFloor, by, picks = [] } = member
  const price = priceOf(member, builds)
  if (!price || !next) return undefined
  const size = sizeText(next.kind, changeBy(now, next) ?? 0)
  const number = kindName(next.kind)
  if (price === "pins") return t.forPins(number, size)
  if (price === "recharge" && erFloor !== undefined) {
    const [from, to] = [now, next].map(({ stats }) => stats.enerRech_)
    const least = { min: erFloor }
    const below = t.belowFloor(
      whole("enerRech_", from ?? 0, least),
      whole("enerRech_", erFloor, least),
    )
    if ((to ?? 0) <= (from ?? 0) + SOME) return below
    return below + t.mends(whole("enerRech_", to ?? 0, least), size, number)
  }
  const build = builds.find(({ id }) => id === by)
  if (price === "sets" && build) {
    // Of a build with sets to pick from, those the pieces come to.
    const way = wornWay(
      picks.map(({ artifact }) => artifact),
      buildNeed(build),
    )
    const made = way?.length ? { sets: way.map(({ key }) => key), pieces: piecesOf(build) } : build
    return t.forSets(setsName(made), number, size)
  }
  return price === "limits" ? t.forLimits(number, size) : t.forMains(number, size)
}
