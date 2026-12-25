// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { ArrowRight, Check, Lock, LockOpen, Recycle, Star, Trash2 } from "lucide-react"
import { memo, useCallback, useMemo, useState } from "react"
import { Bar } from "@/components/Bar"
import { ClearFilters, EmptyState } from "@/components/EmptyState"
import { FilterChip } from "@/components/FilterChip"
import { LabeledSelect } from "@/components/LabeledSelect"
import {
  isInGroup,
  KEEP_CHANCES,
  KEEP_GRADES,
  openedOf,
  type Picked,
  type PieceId,
  TIDY_GROUPS,
  type TidyGroup,
} from "@/domain/gearTidy"
import { bagOrder, lockable, lockTargets } from "@/domain/ingame"
import { text } from "@/i18n"
import { formatNumber } from "@/lib/format"
import { WINDOWS } from "@/lib/platform"
import { useBatches } from "@/lib/useBatches"
import { useAccountStore } from "@/stores/accountStore"
import { useGearStore } from "@/stores/gearStore"
import { useGearViewStore } from "@/stores/gearViewStore"
import { useIngameStore } from "@/stores/ingameStore"
import { ChanceRing } from "./ChanceRing"
import { TidyCard } from "./TidyCard"
import { TidyFilters, useTidyFilters } from "./TidyFilters"
import type { GearProps } from "./useSolo"
import { type TidyRow, useTidy } from "./useTidy"
import { useWorking } from "./useWorking"
import { ValuePanel } from "./ValuePanel"
import { chanceText, tableOf } from "./values"
import { WearerPicker } from "./WearerPicker"

const t = text.gear.tidy
/** Cards shown again (the same row after a filter) are not drawn again. */
const Card = memo(TidyCard)
const ICONS: Record<TidyGroup, typeof Lock | null> = {
  lock: Lock,
  unlock: LockOpen,
  drop: Trash2,
  feed: Recycle,
  all: null,
}
/** The groups listed from the most valued down; the others start with those to miss the least. */
const HIGH_FIRST: readonly TidyGroup[] = ["lock", "all"]

type Props = GearProps & { uid: number | null }

/**
 * Every 5-star artifact by whether it is worth keeping and why: those to lock and to unlock,
 * which can be done in the game, those marked to let go, and those to level others with.
 */
export function TidyView({ uid, ...props }: Props) {
  const { account, gear } = props
  const table = useMemo(() => tableOf(account, gear), [account, gear])
  const grade = useGearViewStore(s => s.keepGrade)
  const chance = useGearViewStore(s => s.keepChance)
  // Without the marks saved, pieces marked to keep would be unlocked.
  const hasMarks = useGearStore(s => s.status === "ready")
  const { setKeepGrade, setKeepChance } = useGearViewStore.getState()
  const { rows, isComplete, done, total, error } = useTidy(props, table)
  useWorking(rows !== null && !isComplete && error === null, error)
  if (table.wearers.length === 0) return <EmptyState>{text.gear.noWearers}</EmptyState>
  return (
    <>
      <p className="text-[12px] text-muted">{t.line}</p>
      <div className="flex flex-wrap items-center gap-2">
        <LabeledSelect
          label={t.keepGrade}
          value={grade}
          options={KEEP_GRADES.map(value => ({ value, label: t.atLeast(value) }))}
          onChange={value => {
            const next = KEEP_GRADES.find(each => each === value)
            if (next) setKeepGrade(next)
          }}
        />
        <LabeledSelect
          label={text.gear.seeds.least}
          value={String(chance)}
          options={KEEP_CHANCES.map(value => ({ value: String(value), label: chanceText(value) }))}
          onChange={value => setKeepChance(Number(value))}
        />
        <WearerPicker wearers={table.wearers} />
        {WINDOWS && uid !== null && rows && (
          <span className="ml-auto flex flex-wrap gap-2">
            {(["unlock", "lock"] as const).map(change => (
              <LockButton
                key={change}
                change={change}
                rows={rows}
                account={account}
                uid={uid}
                isDisabled={!isComplete || !hasMarks}
              />
            ))}
          </span>
        )}
      </div>
      {rows ? (
        <List rows={rows} table={table} uid={uid} grade={grade} account={account} />
      ) : error !== null ? (
        <EmptyState>{text.gear.team.failed}</EmptyState>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-[16px] border border-border border-dashed px-4 py-10 text-[13px] text-muted">
          <p className="tabular">{t.working(formatNumber(done), formatNumber(total))}</p>
          <Bar value={done / total} className="w-60" />
        </div>
      )}
    </>
  )
}

type LockButtonProps = Pick<GearProps, "account"> & {
  change: "lock" | "unlock"
  rows: readonly TidyRow[]
  uid: number
  isDisabled: boolean
}

/** Locks or unlocks in the game all the pieces suggested for it, whatever the filters show. */
function LockButton({ change, rows, account, uid, isDisabled }: LockButtonProps) {
  const { artifacts } = account
  const lock = change === "lock"
  const guids = rows.flatMap(({ artifact, change: own }) =>
    own === change && lockable(artifact) ? [artifact.guid] : [],
  )
  const targets = lockTargets(artifacts, new Set(guids), lock)
  const Icon = lock ? Lock : LockOpen
  return (
    <Button
      variant={lock ? "primary" : "outline"}
      isDisabled={isDisabled || targets.length === 0}
      onPress={() =>
        useIngameStore.getState().ask({
          uid,
          lock,
          order: bagOrder(artifacts),
          total: artifacts.length,
          targets,
        })
      }
    >
      <Icon aria-hidden className="size-4" />
      {(lock ? t.lock : t.unlock)(targets.length)}
    </Button>
  )
}

type ListProps = Pick<GearProps, "account"> & {
  rows: readonly TidyRow[]
  table: ReturnType<typeof tableOf>
  uid: number | null
  grade: string
}

function List({ rows, table, uid, grade, account }: ListProps) {
  const token = useAccountStore(s => s.shownAccount)
  const chosen = useAccountStore(s => s.shownSelected)
  const group = useGearViewStore(s => s.group)
  const { setGroup, reset } = useGearViewStore.getState()
  const filters = useTidyFilters(rows)
  const { slot, set, main, levels, passes } = filters
  const inGroup = useMemo(() => rows.filter(row => isInGroup(group, row)), [rows, group])
  const shown = useMemo(() => {
    const way = HIGH_FIRST.includes(group) ? -1 : 1
    return inGroup
      .filter(({ artifact }) => passes(artifact))
      .sort((a, b) => way * (a.ranked.value - b.ranked.value))
  }, [inGroup, group, passes])
  const narrowed = [token, chosen, group, slot, set, main, levels]
  const { visible, more, sentinel } = useBatches(shown, narrowed)
  const listed = JSON.stringify(narrowed)
  const [picked, setPicked] = useState<Picked>()
  const pick = useCallback((id: PieceId) => setPicked({ id, listed }), [listed])
  const opened = openedOf(rows, visible, picked, listed)
  return (
    <>
      <Legend />
      <fieldset aria-label={t.byGroup} className="flex flex-wrap gap-1.5">
        {TIDY_GROUPS.map(each => {
          const Icon = ICONS[each]
          return (
            <FilterChip key={each} pressed={group === each} onPress={() => setGroup(each)}>
              {Icon && <Icon aria-hidden size={14} />}
              {t.groups[each]}
              <span className="tabular">
                {formatNumber(rows.filter(row => isInGroup(each, row)).length)}
              </span>
            </FilterChip>
          )
        })}
      </fieldset>
      <TidyFilters {...filters} shown={shown.length} total={inGroup.length} most={rows.length} />
      {shown.length === 0 ? (
        inGroup.length === 0 ? (
          <EmptyState>{t.none[group]}</EmptyState>
        ) : (
          <EmptyState action={<ClearFilters onPress={reset} />}>{text.gear.value.none}</EmptyState>
        )
      ) : (
        <div className="grid items-start gap-4 min-[900px]:grid-cols-[minmax(0,1fr)_minmax(300px,380px)]">
          <section
            aria-label={t.list}
            className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-3"
          >
            {visible.map(row => (
              <Card
                key={row.id}
                row={row}
                artifacts={account.artifacts}
                grade={grade}
                selected={row === opened}
                onSelect={pick}
              />
            ))}
          </section>
          {opened && (
            <aside className="order-first min-[900px]:sticky min-[900px]:top-4 min-[900px]:order-none">
              <ValuePanel
                table={table}
                tidy={opened}
                grade={grade}
                uid={uid}
                onMark={() => pick(opened.id)}
              />
            </aside>
          )}
        </div>
      )}
      {more && <div ref={sentinel} aria-hidden className="h-px" />}
    </>
  )
}

/** What the marks on the cards mean. */
function Legend() {
  const marks = [
    [<span key="worn" className="size-2.5 rounded-full border-2 border-accent" />, t.legend.worn],
    [<Star key="star" size={14} fill="currentColor" className="text-(--gold-fg)" />, t.legend.star],
    [<Check key="used" size={14} className="text-(--ok)" />, t.legend.used],
    [<ChanceRing key="chance" isSmall chance={0.62} />, t.legend.chance],
    [
      <span key="lock" className="flex items-center gap-0.5 text-(--accent-text)">
        <LockOpen size={14} />
        <ArrowRight size={12} />
        <Lock size={14} />
      </span>,
      t.legend.lock,
    ],
  ] as const
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
      {marks.map(([mark, says]) => (
        <li key={says} className="flex items-center gap-1.5">
          <span aria-hidden className="contents">
            {mark}
          </span>
          {says}
        </li>
      ))}
    </ul>
  )
}
