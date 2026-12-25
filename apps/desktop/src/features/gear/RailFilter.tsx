// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { ListFilter, Star } from "lucide-react"
import { type ReactNode, useState } from "react"
import { ElementFilter } from "@/components/ElementFilter"
import { ElementIcon } from "@/components/ElementIcon"
import { FilterChip } from "@/components/FilterChip"
import { GlyphIcon } from "@/components/GlyphIcon"
import { WEAPON_TYPE_ICONS, WEAPON_TYPES } from "@/domain/elements"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatNumber } from "@/lib/format"
import { type RailTab, useGearViewStore } from "@/stores/gearViewStore"

const t = text.gear.rail
const RARITIES = [5, 4] as const
const STAR_TONES: Record<number, string> = { 5: "text-(--gold-fg)", 4: "text-(--purple-fg)" }

/** A status a tab tells of its characters; `count` is of those the other filters leave. */
export type StatusOption = { id: string; label: string; icon: ReactNode; count?: number }

type Props = { tab: RailTab; statuses: readonly StatusOption[]; shown: number; total: number }

/**
 * The filters of the list of characters: one line with those chosen, as icons, and how many are
 * shown. With the pointer or the keyboard on it, every choice opens over the list, which so does
 * not move under the pointer; a press on the line does the same for touch.
 */
export function RailFilter({ tab, statuses, shown, total }: Props) {
  const [open, setOpen] = useState(false)
  const { element, weaponType, rarity } = useGearViewStore(s => s.rail)
  const query = useGearViewStore(s => s.rail.query.trim())
  const status = useGearViewStore(s => s.status[tab])
  const { setRail, setStatus, resetRail } = useGearViewStore.getState()
  const picked = statuses.find(({ id }) => id === status)
  const some = element !== null || weaponType !== null || rarity !== null || picked !== undefined
  const count = (
    <span className="tabular ml-auto text-[12px] text-muted">
      {some || query !== "" ? `${formatNumber(shown)} / ` : ""}
      {formatNumber(total)}
    </span>
  )
  return (
    <fieldset
      aria-label={t.filter}
      className="relative"
      onPointerEnter={e => {
        if (e.pointerType === "mouse") setOpen(true)
      }}
      onPointerLeave={e => {
        if (e.pointerType === "mouse") setOpen(false)
      }}
      onFocus={e => {
        if (e.target.matches(":focus-visible")) setOpen(true)
      }}
      onBlur={e => {
        const { currentTarget, relatedTarget } = e
        if (currentTarget.contains(relatedTarget)) return
        // A press on what takes no focus also gets here, with the pointer still inside.
        if (relatedTarget !== null || !currentTarget.matches(":hover")) setOpen(false)
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-7 w-full cursor-pointer items-center gap-1.5 rounded-[8px] px-2 text-left text-[12px] text-muted transition-colors duration-150 hover:bg-default focus-visible:outline-2 focus-visible:outline-(--focus) motion-reduce:transition-none"
      >
        <ListFilter aria-hidden size={14} className="flex-none" />
        {!some && t.filter}
        <span className="flex items-center gap-1.5 text-foreground">
          {element && <ElementIcon element={element} className="size-4 text-[10px]" />}
          {weaponType && <GlyphIcon icon={WEAPON_TYPE_ICONS[weaponType]} className="size-4" />}
          {rarity !== null && <Stars rarity={rarity} />}
          {picked?.icon}
        </span>
        {count}
      </button>
      <div
        className={cn(
          "absolute inset-x-[-4px] top-[-4px] z-10 flex origin-top flex-col gap-1.5 rounded-[12px] border border-border bg-overlay p-2 shadow-(--pop-shadow) transition-[opacity,scale,visibility] duration-200 ease-(--mg-ease-soft) motion-reduce:transition-none",
          !open && "pointer-events-none invisible scale-90 opacity-0",
        )}
      >
        <ElementFilter
          value={element}
          onPick={next => setRail({ element: next })}
          size="s"
          className="min-w-0 flex-nowrap gap-0"
          chipClassName="w-auto min-w-0 flex-1"
        />
        <fieldset aria-label={t.byWeapon} className="flex min-w-0 gap-0.5">
          {WEAPON_TYPES.map(type => (
            <FilterChip
              key={type}
              pressed={weaponType === type}
              onPress={() => setRail({ weaponType: weaponType === type ? null : type })}
              label={text.game.weaponTypes[type]}
              size="s"
              className="min-w-0 flex-1 justify-center px-0"
            >
              <GlyphIcon icon={WEAPON_TYPE_ICONS[type]} className="size-[18px]" />
            </FilterChip>
          ))}
        </fieldset>
        <fieldset
          aria-label={text.characters.byRarity}
          className="flex flex-wrap items-center gap-1"
        >
          {RARITIES.map(option => (
            <FilterChip
              key={option}
              pressed={rarity === option}
              onPress={() => setRail({ rarity: rarity === option ? null : option })}
              label={t.star(option)}
              size="s"
              className="px-2"
            >
              <Stars rarity={option} pressed={rarity === option} />
            </FilterChip>
          ))}
          {count}
        </fieldset>
        <fieldset aria-label={t.byStatus} className="flex flex-wrap items-center gap-1">
          {statuses.map(({ id, label, icon, count }) => (
            <FilterChip
              key={id}
              pressed={status === id}
              onPress={() => setStatus(tab, status === id ? null : id)}
              label={label}
              size="s"
              className="gap-1 px-2"
            >
              {icon}
              {count !== undefined && <span className="tabular">{formatNumber(count)}</span>}
            </FilterChip>
          ))}
          <button
            type="button"
            // Out of reach, not gone: the focus it had would close the block.
            aria-disabled={(!some && query === "") || undefined}
            onClick={() => resetRail(tab)}
            className={cn(
              "ml-auto cursor-pointer rounded-[6px] px-1.5 py-0.5 text-[12px] text-muted transition-opacity duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-(--focus) motion-reduce:transition-none",
              !some && query === "" && "pointer-events-none opacity-0",
            )}
          >
            {t.clear}
          </button>
        </fieldset>
      </div>
    </fieldset>
  )
}

function Stars({ rarity, pressed = false }: { rarity: number; pressed?: boolean }) {
  return (
    <span className={cn("flex items-center gap-0.5 text-[12px]", !pressed && STAR_TONES[rarity])}>
      <span className="tabular">{rarity}</span>
      <Star aria-hidden size={12} className="fill-current" />
    </span>
  )
}
