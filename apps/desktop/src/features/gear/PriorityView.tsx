// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { type KeyboardEvent, useMemo, useRef } from "react"
import { flushSync } from "react-dom"
import { ElementIcon } from "@/components/ElementIcon"
import { EmptyState } from "@/components/EmptyState"
import { Tip } from "@/components/Tip"
import type { Account } from "@/domain/account"
import { type GearData, TIER_COUNT } from "@/domain/gear"
import { heldPins } from "@/domain/gearPins"
import { gearable } from "@/domain/gearTeam"
import { COLUMNS, columnOf, dropInTier, placeInTier, stepInTier, tierOf } from "@/domain/gearTiers"
import { characterData } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { useGearStore } from "@/stores/gearStore"
import { useGearViewStore } from "@/stores/gearViewStore"
import { BoardFace } from "./BoardFace"
import { TIER_TONES } from "./tiers"
import { unownedKeys } from "./unowned"
import { type BoardDrop, POOL, useBoardDrag } from "./useBoardDrag"

const t = text.gear.priority
const CELL = "flex min-h-[58px] flex-wrap content-start gap-1 border-(--separator) border-l p-1.5"

type Props = { account: Account; gear: GearData }

/**
 * The board characters are ranked on: a row for each tier, the first picking its artifacts
 * first, and a column for each element. The characters in no tier wait in the last row; a face
 * is dragged from one row to another, or moved with the arrow keys. Those the account does not have
 * can be shown too, to be ranked only.
 */
export function PriorityView({ account, gear }: Props) {
  const board = useRef<HTMLDivElement>(null)
  const { weights, pins, kept } = gear
  const people = useMemo(() => gearable(account, { weights }), [account, weights])
  const showsUnowned = useGearViewStore(s => s.unowned)
  const unowned = useMemo(
    () => (showsUnowned ? unownedKeys(account.characters) : []),
    [account, showsUnowned],
  )
  const held = useMemo(() => heldPins({ pins, kept }, account), [account, pins, kept])
  // One with a piece pinned takes part as well.
  const wears = new Map(
    people.map(({ character, worn, wielder }) => [
      character.key,
      worn.length > 0 || held.has(wielder),
    ]),
  )
  const constellations = new Map(
    people.map(({ character }) => [character.key, character.constellation]),
  )
  const shown = new Set([...wears.keys(), ...unowned])
  const tiers = Array.from({ length: TIER_COUNT }, (_, tier) =>
    (gear.tiers[tier] ?? []).filter(key => shown.has(key)),
  )
  const ranked = new Set(tiers.flat())
  const byRarity = (a: string, b: string) =>
    (characterData(b).rarity ?? 0) - (characterData(a).rarity ?? 0)
  const owned = people
    .map(each => each.character)
    .sort((a, b) => byRarity(a.key, b.key) || b.level - a.level)
    .map(({ key }) => key)
  const pool = [...owned, ...unowned.toSorted(byRarity)].filter(key => !ranked.has(key))
  const columns = COLUMNS.filter(
    column => column !== null || [...shown].some(key => columnOf(key) === null),
  )
  const save = (next: string[][]) =>
    useGearStore.getState().change(data => ({ ...data, tiers: next }))
  const drop = ({ key, tier, over }: BoardDrop) => {
    const from = tierOf(gear.tiers, key)
    if (over === key || (tier === null && from < 0)) return
    save(
      tier === null ? placeInTier(gear.tiers, key, null) : dropInTier(gear.tiers, key, tier, over),
    )
  }
  const drag = useBoardDrag(drop)
  const heldColumn = drag.held === null ? undefined : columnOf(drag.held)

  const onKey = (e: KeyboardEvent<HTMLElement>, key: string) => {
    const from = tierOf(gear.tiers, key)
    let next: string[][]
    if (e.key === "ArrowUp" && from !== 0) {
      next = placeInTier(gear.tiers, key, from < 0 ? TIER_COUNT - 1 : from - 1)
    } else if (e.key === "ArrowDown" && from >= 0) {
      next = placeInTier(gear.tiers, key, from === TIER_COUNT - 1 ? null : from + 1)
    } else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && from >= 0) {
      next = stepInTier(gear.tiers, key, e.key === "ArrowLeft" ? -1 : 1, each => shown.has(each))
    } else {
      return
    }
    e.preventDefault()
    flushSync(() => save(next))
    // The face is drawn anew in another cell, which took the focus away.
    board.current?.querySelector<HTMLElement>(`[data-face="${CSS.escape(key)}"]`)?.focus()
  }

  if (people.length === 0) return <EmptyState>{text.gear.noWearers}</EmptyState>
  const rows = [...tiers.map((keys, tier) => ({ tier, keys })), { tier: null, keys: pool }]
  return (
    <>
      <p className="text-[12px] text-muted">{t.line}</p>
      <div
        ref={board}
        className="glass grid overflow-hidden rounded-[16px] border border-border bg-surface"
        style={{ gridTemplateColumns: `3.5rem repeat(${columns.length}, minmax(0, 1fr))` }}
      >
        <span />
        {columns.map(column => (
          <div
            key={column ?? "other"}
            className="flex items-center justify-center gap-1.5 border-(--separator) border-l px-1 py-2 text-[13px]"
          >
            {column && <ElementIcon element={column} className="size-4 flex-none" />}
            <span
              className="truncate font-semibold"
              style={column ? { color: `var(--el-${column})` } : undefined}
            >
              {column ? text.game.elements[column] : t.other}
            </span>
            <span className="tabular text-[12px] text-muted">
              {tiers.flat().filter(key => columnOf(key) === column).length}
            </span>
          </div>
        ))}
        {rows.map(({ tier, keys }) => {
          const row = tier ?? POOL
          const over = drag.held !== null && drag.target === tier
          return (
            <div key={row} className="contents">
              <div
                data-tier={row}
                className={cn(
                  "flex items-center justify-center border-(--separator) border-t text-center font-semibold",
                  tier === null
                    ? "bg-surface-secondary text-[11px] text-muted"
                    : cn("text-[16px]", TIER_TONES[tier]),
                )}
              >
                {tier === null ? t.pool : t.tier(tier)}
              </div>
              {columns.map(column => (
                <div
                  key={column ?? "other"}
                  data-tier={row}
                  className={cn(
                    CELL,
                    "border-t transition-colors duration-150 motion-reduce:transition-none",
                    over && column === heldColumn && "bg-(--accent-soft)",
                  )}
                >
                  {keys
                    .filter(key => columnOf(key) === column)
                    .map(key => {
                      const { name } = characterData(key)
                      const constellation = constellations.get(key)
                      const idle = tier === null && wears.get(key) === false
                      const says =
                        constellation === undefined
                          ? t.unownedTip(name)
                          : `${name} \u00b7 ${text.characters.constellationValue(constellation)}`
                      return (
                        <Tip
                          key={key}
                          // None while a face is dragged over the others.
                          content={drag.held !== null ? undefined : idle ? t.idleTip(says) : says}
                          className="flex"
                        >
                          <button
                            type="button"
                            {...drag.face(key)}
                            aria-label={t.face(says, tier === null ? t.pool : t.tier(tier))}
                            onKeyDown={e => onKey(e, key)}
                            className={cn(
                              "cursor-grab touch-none rounded-[8px] transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-(--focus) focus-visible:outline-offset-1 motion-reduce:transition-none",
                              drag.held === key ? "opacity-25" : idle && "opacity-45",
                            )}
                          >
                            <BoardFace characterKey={key} constellation={constellation} />
                          </button>
                        </Tip>
                      )
                    })}
                </div>
              ))}
            </div>
          )
        })}
      </div>
      {pool.some(key => wears.get(key) === false) && (
        <p className="text-[12px] text-muted">{t.idle}</p>
      )}
      {unowned.length > 0 && <p className="text-[12px] text-muted">{t.unownedNote}</p>}
      {drag.held !== null && (
        <div
          ref={drag.ghost}
          aria-hidden
          className="pointer-events-none fixed top-0 left-0 z-50 -mt-5 -ml-5"
        >
          <BoardFace
            characterKey={drag.held}
            constellation={constellations.get(drag.held)}
            className="scale-110 rounded-[8px] shadow-(--drag-shadow)"
          />
        </div>
      )}
    </>
  )
}
