// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { ColumnHeader } from "@/components/ColumnHeader"
import { CopyLink } from "@/components/CopyLink"
import { DoneBadge } from "@/components/DoneBadge"
import { GameIcon } from "@/components/GameIcon"
import { iconTone } from "@/components/RarityChip"
import type { FurnishingInfo, NeedRow, RealmCost, SetRow, UnitRow } from "@/domain/furnishing"
import { lookup } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatNumber } from "@/lib/format"
import { type SortValues, sortRows } from "@/lib/sortRows"
import { type GettingFilter, type UnitSortKey, useRealmListStore } from "@/stores/realmListStore"

const t = text.furnishingPage
const REALM_CURRENCY = lookup("materials", "RealmCurrency")
const GETTINGS: GettingFilter[] = ["craft", "buy", "blueprint"]
const SORT_VALUES: SortValues<UnitRow, UnitSortKey> = {
  name: u => u.info.name,
  need: u => u.need,
  have: u => u.have,
  short: u => u.short,
}

/** An amount of Realm Currency: its icon, then the count. */
export function Coins({ amount, className }: { amount: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 align-middle tabular", className)}>
      <GameIcon
        icon={REALM_CURRENCY.icon}
        label={REALM_CURRENCY.name}
        className="size-4 text-[10px]"
      />
      ×{formatNumber(amount)}
    </span>
  )
}

/**
 * An opened set: each furnishing with what the bag holds and how it is come by, then what making
 * the lacking ones costs against the bag (the whole set's without the bag's counts), and what
 * buying from Tubby costs. `coins` is the Realm Currency held.
 */
export function SetDetail({ row, bag, coins }: { row: SetRow; bag: boolean; coins?: number }) {
  return (
    <div className="flex flex-col gap-3 px-3 pt-1 pb-3">
      <UnitTable caption={t.units} units={row.units} bag={bag} />
      <MaterialList title={bag ? t.materials : t.materialsWhole} materials={row.materials} />
      <CoinCost title={bag ? t.coins : t.coinsWhole} cost={row.coins} have={coins} />
    </div>
  )
}

/** The Realm Currency buying the lacking from Tubby costs, against what is held. */
export function CoinCost({ title, cost, have }: { title: string; cost: RealmCost; have?: number }) {
  const short = have !== undefined && cost.cost > have
  return (
    <div className="flex flex-col gap-1">
      <span className="font-semibold text-[13px]">{title}</span>
      <span className="flex items-center text-[13px] tabular">
        <Coins amount={cost.cost} />
        {have !== undefined && (
          <span className={cn("ml-2 text-[12px]", short ? "text-(--err)" : "text-muted")}>
            {t.coinsHave(have)}
          </span>
        )}
      </span>
      <span className="text-[12px] text-muted">
        {t.coinsNote}
        {cost.other > 0 && t.coinsOther(cost.other)}
      </span>
    </div>
  )
}

type TableProps = {
  caption: string
  units: (UnitRow | NeedRow)[]
  bag: boolean
  /** Adds a column of the sets each furnishing is for. */
  usedBy?: boolean
  /** The headers sort the rows and filter them by how they are come by (the furnishings view). */
  sortable?: boolean
}

/** Furnishings with what is needed, what the bag holds and lacks, and how each is come by. */
export function UnitTable({ caption, units, bag, usedBy = false, sortable = false }: TableProps) {
  const sort = useRealmListStore(s => s.unitSort)
  const getting = useRealmListStore(s => s.getting)
  const { setUnitSort, setGetting } = useRealmListStore.getState()
  const sortBy = (key: UnitSortKey, firstDesc = true) =>
    sortable ? { key, sort, onSort: setUnitSort, firstDesc } : undefined
  const rows = sortable ? sortRows(units, sort, SORT_VALUES) : units
  // Out into the padding, so the cells line up with the text around the table.
  return (
    <table className="-mx-3 w-[calc(100%+1.5rem)] text-[13px]">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr>
          <ColumnHeader label={t.columns.item} sortBy={sortBy("name", false)} />
          <ColumnHeader label={t.columns.need} end className="w-20" sortBy={sortBy("need")} />
          {bag && (
            <ColumnHeader label={t.columns.have} end className="w-20" sortBy={sortBy("have")} />
          )}
          {bag && (
            <ColumnHeader label={t.columns.short} end className="w-20" sortBy={sortBy("short")} />
          )}
          <ColumnHeader
            label={t.columns.getting}
            className={cn("pl-4", usedBy ? "w-[32%]" : "w-[44%]")}
            filterBy={
              sortable
                ? {
                    picks: getting,
                    all: t.setFilters.all,
                    options: GETTINGS.map(value => ({ value, label: t.getting[value] ?? value })),
                    onPick: setGetting,
                  }
                : undefined
            }
          />
          {usedBy && <ColumnHeader label={t.columns.usedBy} className="w-[22%] pl-4" />}
        </tr>
      </thead>
      <tbody>
        {rows.map(unit => (
          <Unit key={unit.id} unit={unit} bag={bag} usedBy={usedBy} />
        ))}
      </tbody>
    </table>
  )
}

function Unit({ unit, bag, usedBy }: { unit: UnitRow | NeedRow; bag: boolean; usedBy: boolean }) {
  const short = unit.short ?? 0
  return (
    <tr className={cn("border-border border-t", bag && short === 0 && "text-muted")}>
      <td className="px-3 py-1.5">
        <span className="flex items-center gap-2">
          <GameIcon
            icon={unit.info.icon}
            label={unit.info.name}
            className={cn("size-8 rounded-[6px]", iconTone(unit.info.rarity))}
          />
          <CopyLink
            value={unit.info.name}
            label={t.copyName}
            copiedLabel={t.copied}
            className="text-inherit"
          />
        </span>
      </td>
      <td className="px-3 text-right tabular">{formatNumber(unit.need)}</td>
      {bag && <td className="px-3 text-right tabular">{formatNumber(unit.have ?? 0)}</td>}
      {bag && (
        <td className={cn("px-3 text-right tabular", short > 0 && "text-(--err)")}>
          {short > 0 ? formatNumber(short) : <DoneBadge inline label={t.complete} />}
        </td>
      )}
      <td className="py-1.5 pr-3 pl-4">
        <span className="flex flex-col">
          <span className={cn(unit.getting === "blueprint" && "text-(--warn)")}>
            {t.getting[unit.getting]}
          </span>
          <span className="text-[12px] text-muted">
            {unit.getting === "buy" ? t.sources(unit.info.source ?? []) : recipeText(unit.info)}
          </span>
          <Price unit={unit} />
        </span>
      </td>
      {usedBy && "sets" in unit && (
        <td className="py-1.5 pr-3 pl-4 text-[12px] text-muted">{t.usedBy(unit.sets)}</td>
      )}
    </tr>
  )
}

/** What Tubby sells a piece to buy, or a blueprint not learned, for. */
function Price({ unit }: { unit: UnitRow }) {
  const { price, blueprintPrice } = unit.info
  const [said, amount] =
    unit.getting === "buy"
      ? [t.price, price]
      : unit.getting === "blueprint"
        ? [t.blueprintPrice, blueprintPrice]
        : []
  if (amount === undefined) return null
  return (
    <span className="mt-0.5 flex items-center text-[12px] text-muted">
      {said}
      <Coins amount={amount} />
    </span>
  )
}

/** "Recipe: ...", the materials making one takes, each count on the line its name ends on. */
export function recipeText(info: FurnishingInfo) {
  const parts = Object.entries(info.recipe ?? {}).map(
    ([key, count]) => `${lookup("materials", key).name}\u00a0×${formatNumber(count)}`,
  )
  return parts.length > 0 ? t.recipe(parts) : undefined
}

type MaterialListProps = {
  /** None where a card's header has it. */
  title?: string
  materials: { key: string; need: number; have: number }[]
  /** What an empty list says; by default that nothing lacking can be made. */
  empty?: string
}

/** Materials, each with what the bag holds against what is needed. */
export function MaterialList({ title, materials, empty = t.noMaterials }: MaterialListProps) {
  return (
    <div className="flex flex-col gap-2">
      {title && <span className="font-semibold text-[13px]">{title}</span>}
      {materials.length === 0 ? (
        <span className="text-[12px] text-muted">{empty}</span>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {materials.map(m => {
            const { name, icon } = lookup("materials", m.key)
            const lacking = m.need - m.have
            return (
              <li
                key={m.key}
                className="flex items-center gap-2 rounded-[12px] bg-surface-secondary py-1 pr-3 pl-1"
              >
                <GameIcon
                  icon={icon}
                  label={name}
                  className={cn("size-7 rounded-[6px]", iconTone(1))}
                />
                <span className="flex flex-col text-[12px] leading-tight">
                  <span>{name}</span>
                  <span className="tabular">
                    {formatNumber(m.have)} / {formatNumber(m.need)}{" "}
                    {lacking > 0 ? (
                      <span className="text-(--err)">{t.materialShort(lacking)}</span>
                    ) : (
                      <DoneBadge inline />
                    )}
                  </span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
