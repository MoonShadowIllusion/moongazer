// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { DoorOpen, GripVertical } from "lucide-react"
import { useState } from "react"
import { CardHeader } from "@/components/CardHeader"
import { CheckboxField } from "@/components/CheckboxField"
import { EmptyLine } from "@/components/EmptyState"
import { GLIDES, Panel } from "@/components/Panel"
import { RollingNumber } from "@/components/RollingNumber"
import { Tip, useTip } from "@/components/Tip"
import { isConvertCost } from "@/domain/convert"
import { isUnknown, SLOTS, unknownSlot } from "@/domain/customCharacter"
import { WEAPON_SLOTS } from "@/domain/customWeapon"
import { materialTypeName } from "@/domain/names"
import {
  knownLike,
  type MaterialTotal,
  MORA_EXP_GROUP,
  orderGroups,
  SPECIALTY_GROUP,
  summaryGroup,
  WEEKLY_BOSS_GROUP,
  WORLD_BOSS_GROUP,
} from "@/domain/plan"
import { moveSummaryGroup } from "@/domain/planEdits"
import { type DomainDay, tierOf } from "@/domain/planner"
import { farmToday } from "@/domain/today"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatMonthDay, formatTime } from "@/lib/format"
import { useDragOrder } from "@/lib/useDragOrder"
import { useListGlide } from "@/lib/useListGlide"
import { usePlannerStore } from "@/stores/plannerStore"
import {
  amountTip,
  cellLabel,
  isMet,
  lineView,
  Mark,
  MaterialIcon,
  materialTip,
  recipeNote,
  useBagHolds,
} from "./MaterialCell"
import { GroupResin, ResinTotal, type ResinTotalProps } from "./ResinSummary"

const t = text.planner
/**
 * Material cells: five to a row, spread over the column so the rows line up
 * across groups; wrapped as they come when the panels sit under the cards.
 */
const CELLS =
  "flex flex-wrap gap-2 lg:grid lg:grid-cols-[repeat(5,48px)] lg:justify-between lg:gap-x-0"

type Totals = ReadonlyMap<string, MaterialTotal>

/** Where a material's group goes by default: Mora and EXP first, then by the game's type. */
function groupRank(key: string) {
  const id = summaryGroup(key)
  if (id === MORA_EXP_GROUP) return -1
  // Weekly bosses' drops right before the world bosses', whose type they share.
  return (lineView(knownLike(key)).typeOrder ?? 999) - (id === WEEKLY_BOSS_GROUP ? 0.5 : 0)
}

const GROUP_NAMES: Record<string, string> = {
  [MORA_EXP_GROUP]: t.moraExp,
  [SPECIALTY_GROUP]: t.specialties,
  [WORLD_BOSS_GROUP]: t.worldBoss,
  [WEEKLY_BOSS_GROUP]: t.weeklyBoss,
}

function groupName(id: string) {
  return GROUP_NAMES[id] ?? materialTypeName(id)
}

/**
 * Within a group: by tier, specialties by region, and materials not known
 * yet after the known ones, by their slot.
 */
function summaryTier(key: string) {
  const unknown = unknownSlot(key)
  if (!unknown) return tierOf(key) + (lineView(key).typeOrder ?? 0) * 10
  const slot =
    unknown.of === "weapon"
      ? SLOTS.length + WEAPON_SLOTS.indexOf(unknown.slot)
      : SLOTS.indexOf(unknown.slot)
  return 1e5 + slot * 10 + unknown.tier
}

/**
 * A total's tip: "x/y", x what the bag holds for the goals that need it, after what combining
 * and converting others used, y what they need; then the recipes of every card's combining and
 * converting added up, and what is still needed after them. x, what they made and what is short
 * under the cell add up to y. Over every card nothing is shared, so the bag itself, `bag` if
 * known, goes unsaid.
 */
export function totalTip(total: MaterialTotal, bag: number | undefined) {
  const held = bag === undefined ? undefined : Math.max(0, bag - total.spentElsewhere)
  const { amount, lines } = amountTip(total.key, held, total.need)
  const recipe = recipeNote({
    key: total.key,
    steps: total.steps ?? [],
    converted: total.conversion,
    need: total.need,
    have: total.have,
  })
  return { amount, lines, recipe }
}

/**
 * A material over every card: its icon over what is still short, red, or what
 * is needed, muted, once there is enough, faded too, or while it is not known yet;
 * amber with a "converted" mark when converting makes up the rest. Cells are all as
 * wide, so a long count is cut short; the tip, the same all over the cell, is `totalTip`.
 */
export function TotalCell({ total }: { total: MaterialTotal }) {
  const view = lineView(total.key)
  const short = !view.unknown && total.have < total.need
  const converted = !short && total.converted > 0
  const met = !converted && isMet(total.key, total.have, total.need)
  // The number cellLabel writes: what is short, or else what is needed.
  const written =
    view.unknown || isConvertCost(total.key) || total.have >= total.need
      ? total.need
      : total.need - total.have
  const { amount, lines, recipe } = totalTip(total, useBagHolds(total.key))
  const tip = useTip<HTMLLIElement>(
    materialTip(view.name, amount, lines, total.goals, recipe, view.drops),
  )
  return (
    <li {...tip.props} data-glide className="flex w-[48px] flex-col items-center gap-0.5">
      <span className={cn("relative", met && "opacity-40")}>
        <MaterialIcon view={view} className="size-11 rounded-[8px] text-[16px]" />
        {converted && <Mark>{t.convertMark}</Mark>}
      </span>
      <span
        className={cn(
          "tabular max-w-full truncate text-[11px]",
          short ? "text-(--err)" : converted ? "text-(--warn)" : "text-muted",
          met && "opacity-70",
        )}
      >
        <RollingNumber text={cellLabel(total.key, total.have, total.need)} value={written} />
      </span>
      {tip.bubble}
    </li>
  )
}

/**
 * Today's weekday, or that every domain is open while they all are, and the
 * domain materials still short that drop today.
 */
export function TodayPanel({ totals, day }: { totals: Totals; day: DomainDay }) {
  const { weekday, allOpen } = day
  const open = farmToday(totals, day)
  const panel = useListGlide<HTMLElement>(totals)
  return (
    <Panel ref={panel} className={GLIDES}>
      <CardHeader title={t.today(weekday)} />
      {allOpen === undefined ? <Weekdays today={weekday} /> : <AllOpen until={allOpen} />}
      {allOpen === undefined && weekday === 6 ? (
        <p className="text-[12px] text-muted">{t.sunday}</p>
      ) : open.length > 0 ? (
        <p className="text-[12px] text-muted">{t.todayHint}</p>
      ) : (
        <EmptyLine className="p-0">{t.todayNone}</EmptyLine>
      )}
      {open.length > 0 && (
        <ul className={CELLS}>
          {open.map(total => (
            <TotalCell key={total.key} total={total} />
          ))}
        </ul>
      )}
    </Panel>
  )
}

function Weekdays({ today }: { today: number }) {
  return (
    <ol aria-hidden className="grid grid-cols-7 gap-1">
      {t.weekdays.map((day, i) => (
        <li
          key={day}
          className={cn(
            "rounded-[6px] py-0.5 text-center text-[12px]",
            i === today ? "bg-accent text-accent-foreground" : "bg-default/40 text-muted",
          )}
        >
          {day}
        </li>
      ))}
    </ol>
  )
}

/** In the weekdays' place while every domain is open, when the weekday does not matter. */
function AllOpen({ until }: { until: number }) {
  return (
    <div className="flex items-center gap-2 rounded-[12px] bg-(--accent-soft) px-3 py-2">
      <DoorOpen aria-hidden size={20} className="flex-none text-(--accent-text)" />
      <div className="flex min-w-0 flex-col">
        <span className="font-semibold text-[13px]">{t.allOpen}</span>
        <span className="flex flex-wrap gap-x-1.5 text-[12px] text-muted">
          <span>{t.abundance}</span>
          {/* On one line: a date breaks at its hyphen. */}
          <span className="whitespace-nowrap tabular">
            {t.until(`${formatMonthDay(until)} ${formatTime(until)}`)}
          </span>
        </span>
      </div>
    </div>
  )
}

type SummaryProps = {
  totals: Totals
  /** The groups the player has moved, in their order. */
  order?: readonly string[]
  /** What the resin estimate goes by; without it none is shown. */
  resin?: ResinTotalProps
}

/**
 * Every card's materials added up by the game's material type; by default
 * only what is short, and what converting makes up and is paid in. Those not
 * known yet are listed with what is needed. The resin estimate goes on top,
 * and each group's part of it by its heading.
 * The groups are dragged into the order the player likes, or moved with the
 * arrow keys on their grips.
 */
export function SummaryPanel({ totals, order, resin }: SummaryProps) {
  const [onlyShort, setOnlyShort] = useState(true)
  const groups = new Map<string, { rank: number; items: MaterialTotal[] }>()
  for (const total of totals.values()) {
    // What converting makes up, and what it is paid in, stay: converting is up to the player.
    const kept = isUnknown(total.key) || total.converted > 0 || isConvertCost(total.key)
    if (onlyShort && !kept && total.have >= total.need) continue
    const id = summaryGroup(total.key)
    const group = groups.get(id) ?? { rank: groupRank(total.key), items: [] }
    // The specialties' group goes where its first region's type would.
    group.rank = Math.min(group.rank, groupRank(total.key))
    group.items.push(total)
    groups.set(id, group)
  }
  const byDefault = [...groups].toSorted(([, a], [, b]) => a.rank - b.rank).map(([id]) => id)
  const ids = orderGroups(byDefault, order)
  const drag = useDragOrder((from, to) =>
    usePlannerStore.getState().change(plan => moveSummaryGroup(plan, ids, from, to)),
  )
  // Not their order, which a drag slides itself.
  const shown = [...groups].map(([id, { items }]) => `${id} ${items.length}`).toSorted()
  const panel = useListGlide<HTMLElement>([...shown, resin?.estimate.rows.length].join())
  return (
    <Panel ref={panel} className={GLIDES}>
      <CardHeader title={t.summary}>
        <CheckboxField size="s" checked={onlyShort} label={t.onlyShort} onChange={setOnlyShort} />
      </CardHeader>
      {resin && <ResinTotal {...resin} />}
      {ids.length === 0 && (
        <div data-glide>
          <EmptyLine className="p-0">{t.summaryEmpty}</EmptyLine>
        </div>
      )}
      {ids.map((id, index) => {
        const name = groupName(id)
        return (
          <section
            key={id}
            {...(ids.length > 1 ? drag.item(index) : {})}
            data-glide
            className="relative -mx-2 -my-1 flex flex-col gap-1.5 rounded-[12px] px-2 py-1 transition-[background-color] duration-200 ease-(--ease-out-soft) data-dragging:bg-overlay motion-reduce:transition-none"
          >
            <div className="flex items-center gap-2">
              <h3 className="flex min-w-0 items-center gap-0.5 text-[12px] text-muted">
                {ids.length > 1 && (
                  <Tip content={t.dragHint} className="contents">
                    <button
                      type="button"
                      {...drag.handle(index)}
                      aria-label={t.dragLabel(name)}
                      className="-ml-1 flex h-5 w-4 flex-none cursor-grab items-center justify-center rounded-[6px] transition-colors duration-150 hover:bg-default/60 hover:text-foreground focus-visible:outline-2 focus-visible:outline-(--focus) focus-visible:outline-offset-2 motion-reduce:transition-none"
                    >
                      <GripVertical aria-hidden size={13} />
                    </button>
                  </Tip>
                )}
                {name}
              </h3>
              {resin && <GroupResin group={id} estimate={resin.estimate} now={resin.now} />}
            </div>
            <ul className={CELLS}>
              {(groups.get(id)?.items ?? [])
                .toSorted((a, b) => summaryTier(a.key) - summaryTier(b.key))
                .map(total => (
                  <TotalCell key={total.key} total={total} />
                ))}
            </ul>
          </section>
        )
      })}
    </Panel>
  )
}
