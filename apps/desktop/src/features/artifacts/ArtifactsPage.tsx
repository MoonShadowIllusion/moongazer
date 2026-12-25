// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { ListChecks } from "lucide-react"
import { memo, useMemo } from "react"
import { ClearFilters, EmptyState } from "@/components/EmptyState"
import { EquipSelect } from "@/components/EquipSelect"
import { FilterChip } from "@/components/FilterChip"
import { GameIcon } from "@/components/GameIcon"
import { GlyphIcon } from "@/components/GlyphIcon"
import { LabeledSelect } from "@/components/LabeledSelect"
import { Notice } from "@/components/Notice"
import { PageHeader } from "@/components/PageHeader"
import { PieceMenu } from "@/components/PieceMenu"
import { ShownCount } from "@/components/ShownCount"
import { SnapshotLine } from "@/components/SnapshotLine"
import { SLOT_ICONS, SLOTS } from "@/domain/good"
import { lookup } from "@/domain/names"
import { useEmptyBody } from "@/features/overview/emptyBody"
import { lang, text } from "@/i18n"
import { formatNumber } from "@/lib/format"
import { WINDOWS } from "@/lib/platform"
import { useBatches } from "@/lib/useBatches"
import { useAccountStore, useCurrentAccount } from "@/stores/accountStore"
import { type ArtifactSort, useArtifactListStore } from "@/stores/artifactListStore"
import { useIngameStore } from "@/stores/ingameStore"
import { useSnapshotStore } from "@/stores/snapshotStore"
import { ArtifactCard } from "./ArtifactCard"
import { type ArtifactRow, artifactRows, setOptions, visibleArtifacts } from "./order"
import { Pickable, PickBar } from "./PickBar"

const t = text.artifacts
/** Cards shown again (the same row after a new snapshot or filter) are not drawn again. */
const Card = memo(MenuCard)
const SORTS: readonly ArtifactSort[] = ["level", "substats", "acquired"]

/**
 * The artifact cards: header, slot filter, set filter, the equipped toggles
 * and sort, then the cards. Blocks are direct children of the page's root so
 * they rise in one after another.
 */
export function ArtifactsPage() {
  const snapshots = useSnapshotStore(s => s.snapshots)
  const loadError = useSnapshotStore(s => s.loadError)
  const emptyBody = useEmptyBody()
  const { snapshot, entry, account } = useCurrentAccount()
  const rows = useMemo(() => account && artifactRows(account.artifacts), [account])
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t.title}
        sub={rows && snapshot && <SnapshotLine snapshot={snapshot} parts={[subtitle(rows)]} />}
      />
      {loadError && !snapshots && (
        <Notice tone="err" title={text.overview.loadFailed} detail={loadError} />
      )}
      {snapshots?.length === 0 && <Notice title={text.overview.emptyTitle} detail={emptyBody} />}
      {snapshot && (!snapshot.hasRaw || entry?.status === "summaryOnly") && (
        <Notice title={text.snapshot.summaryOnly} />
      )}
      {entry?.status === "failed" && (
        <Notice tone="err" title={text.snapshot.loadFailed} detail={entry.message} />
      )}
      {rows &&
        (rows.length === 0 ? (
          <EmptyState>{t.empty}</EmptyState>
        ) : (
          <Artifacts rows={rows} uid={snapshot?.uid ?? null} />
        ))}
    </div>
  )
}

function subtitle(rows: readonly ArtifactRow[]) {
  const equipped = rows.filter(row => row.artifact.location !== "").length
  return t.summary(formatNumber(equipped), formatNumber(rows.length))
}

/** The toolbar and the cards, drawn in batches as the page scrolls. */
function Artifacts({ rows, uid }: { rows: readonly ArtifactRow[]; uid: number | null }) {
  const picking = useIngameStore(s => s.picking)
  const token = useAccountStore(s => s.shownAccount)
  const chosen = useAccountStore(s => s.shownSelected)
  const slot = useArtifactListStore(s => s.slot)
  const picked = useArtifactListStore(s => s.set)
  const equip = useArtifactListStore(s => s.equip)
  const sort = useArtifactListStore(s => s.sort)
  const sets = useMemo(() => setOptions(rows), [rows])
  const options = useMemo(
    () => [
      {
        value: "",
        label: t.allSets,
        hint: formatNumber(rows.length),
      },
      ...sets.map(({ value, label, count }) => ({
        value,
        label,
        hint: formatNumber(count),
        icon: (
          <span aria-hidden className="contents">
            <GameIcon
              icon={lookup("artifactSets", value).icon}
              label={label}
              className="size-full bg-(--gold-bg) text-(--gold-fg) text-[11px]"
            />
          </span>
        ),
      })),
    ],
    [rows, sets],
  )
  // A set picked in another snapshot may be missing here, where the select could not show it.
  const set = sets.some(option => option.value === picked) ? picked : null
  const shown = useMemo(
    () => visibleArtifacts(rows, { slot, set, equip, sort }),
    [rows, slot, set, equip, sort],
  )
  const { visible, more, sentinel } = useBatches(shown, [token, chosen, slot, set, equip, sort])
  const { setSet, setEquip, setSort } = useArtifactListStore.getState()
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SlotFilter />
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <LabeledSelect
            label={t.set}
            value={set ?? ""}
            options={options}
            onChange={value => setSet(value || null)}
            className={lang === "en" ? "w-72" : "w-50"}
          />
          <EquipSelect value={equip} onChange={setEquip} />
          <LabeledSelect
            label={t.sort}
            value={sort}
            options={SORTS.map(option => ({ value: option, label: t.sorts[option] }))}
            onChange={value => {
              const picked = SORTS.find(option => option === value)
              if (picked) setSort(picked)
            }}
          />
          {WINDOWS && !picking && (
            <Button variant="outline" onPress={() => useIngameStore.getState().setPicking(true)}>
              <ListChecks aria-hidden className="size-4" />
              {text.ingame.picker.pick}
            </Button>
          )}
          <ShownCount shown={shown.length} total={rows.length} format={t.shown} />
        </div>
      </div>
      {picking && <PickBar rows={rows} shown={shown} uid={uid} />}
      {shown.length === 0 ? (
        equip === "free" && slot === null && set === null ? (
          <EmptyState>{t.allEquipped}</EmptyState>
        ) : (
          <EmptyState action={<ClearFilters onPress={useArtifactListStore.getState().reset} />}>
            {t.none}
          </EmptyState>
        )
      ) : (
        <section
          aria-label={t.list}
          className="grid grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-3"
        >
          {visible.map(row =>
            picking ? <Pickable key={row.id} row={row} /> : <Card key={row.id} row={row} />,
          )}
        </section>
      )}
      {more && <div ref={sentinel} aria-hidden className="h-px" />}
    </>
  )
}

function MenuCard({ row }: { row: ArtifactRow }) {
  return (
    <PieceMenu artifact={row.artifact} className="grid">
      <ArtifactCard row={row} />
    </PieceMenu>
  )
}

function SlotFilter() {
  const slot = useArtifactListStore(s => s.slot)
  const { setSlot } = useArtifactListStore.getState()
  return (
    <fieldset aria-label={t.bySlot} className="flex flex-wrap gap-1.5">
      <FilterChip pressed={slot === null} onPress={() => setSlot(null)}>
        {t.all}
      </FilterChip>
      {SLOTS.map(option => (
        <FilterChip key={option} pressed={slot === option} onPress={() => setSlot(option)}>
          <GlyphIcon icon={SLOT_ICONS[option]} className="size-4" />
          {text.game.slotsShort[option]}
        </FilterChip>
      ))}
    </fieldset>
  )
}
