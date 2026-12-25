// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { AlertDialog, Button } from "@heroui/react"
import { RotateCcw, Sparkles } from "lucide-react"
import { useMemo, useState } from "react"
import { HEADER_CELL } from "@/components/ColumnHeader"
import { ClearFilters, EmptyLine } from "@/components/EmptyState"
import { FilterChip } from "@/components/FilterChip"
import { GameIcon } from "@/components/GameIcon"
import { Pager } from "@/components/Pager"
import { iconTone } from "@/components/RarityChip"
import { SearchBox } from "@/components/SearchBox"
import { Tip } from "@/components/Tip"
import {
  bannerOf,
  compareIds,
  HARD_PITY,
  luckOf,
  type PoolKey,
  type Pull,
  pullsByPool,
  type RadianceEdit as RadianceEditKind,
  radianceEdit,
  radianceLock,
  type WishRecord,
} from "@/domain/wishes"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatDateTime, formatTimeWithSeconds } from "@/lib/format"
import { useWishViewsStore } from "@/stores/wishViewsStore"
import { itemView, LUCK_BARS } from "./items"
import { markOf, PullTag } from "./PullTag"

const t = text.wishes
const PAGE_SIZE = 50
const RANKS = [5, 4, 3, 0] as const

type Props = {
  /** The pool shown, "all", or null when closed. */
  pool: PoolKey | "all" | null
  name: string
  records: readonly WishRecord[]
  /** The pools the page shows, which the filter offers. */
  shown: readonly PoolKey[]
  onPool: (pool: PoolKey | "all") => void
  onClose: () => void
}

/** Every record, newest first, 50 to a page; three-stars are off until asked for. */
export function FullRecords({ pool, name, records, shown, onPool, onClose }: Props) {
  const ranks = useWishViewsStore(s => s.ranks)
  const query = useWishViewsStore(s => s.query)
  const { setRanks, setQuery } = useWishViewsStore.getState()
  const [page, setPage] = useState(0)
  // The last pool stays rendered while the dialog fades out; each opening starts on page 1.
  const [prev, setPrev] = useState(pool)
  const [last, setLast] = useState(pool)
  if (pool !== prev) {
    setPrev(pool)
    if (pool !== null) setLast(pool)
    if (prev === null) setPage(0)
  }
  const view = pool ?? last
  const all = useMemo(() => {
    const pulls = pullsByPool(records)
    return Object.values(pulls)
      .flat()
      .sort((a, b) => b.time - a.time || compareIds(b.id, a.id))
      .map(pull => ({ pull, item: itemView(pull.itemId, pull.name) }))
  }, [records])
  const inPool = all.filter(row => view === "all" || row.pull.pool === view)
  const q = query.trim().toLowerCase()
  const rows = inPool.filter(
    ({ pull, item }) => ranks.has(pull.rank) && (q === "" || item.name.toLowerCase().includes(q)),
  )
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const shownPage = Math.min(page, pages - 1)
  const toggle = (rank: number) => {
    const next = new Set(ranks)
    if (next.has(rank)) next.delete(rank)
    else next.add(rank)
    setRanks(next)
    setPage(0)
  }
  return (
    <AlertDialog
      isOpen={pool !== null}
      onOpenChange={open => {
        if (!open) onClose()
      }}
    >
      <AlertDialog.Backdrop isDismissable isKeyboardDismissDisabled={false}>
        <AlertDialog.Container>
          <AlertDialog.Dialog className="w-[920px] max-w-full">
            <AlertDialog.Header>
              <AlertDialog.Heading className="flex flex-col">
                <span>{t.full.title}</span>
                <span className="font-normal text-[12px] text-muted tabular">
                  {t.full.sub(
                    name,
                    view === "all" || view === null ? t.full.allScope : t.pools[view],
                    inPool.length,
                  )}
                </span>
              </AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(["all", ...shown] as const).map(key => (
                  <FilterChip
                    key={key}
                    pressed={view === key}
                    onPress={() => {
                      onPool(key)
                      setPage(0)
                    }}
                    size="sm"
                  >
                    {key === "all" ? t.full.allPools : t.pools[key]}
                  </FilterChip>
                ))}
                <span aria-hidden className="mx-1 h-[18px] w-px bg-(--separator)" />
                {RANKS.filter(rank => rank > 0 || inPool.some(row => row.pull.rank === 0)).map(
                  rank => (
                    <FilterChip
                      key={rank}
                      pressed={ranks.has(rank)}
                      onPress={() => toggle(rank)}
                      selected={cn(
                        rank === 5 &&
                          "text-(--gold-fg) before:border-(--gold-fg) before:bg-(--gold-bg)",
                        rank === 4 &&
                          "text-(--purple-fg) before:border-(--purple-fg) before:bg-(--purple-bg)",
                        rank === 3 &&
                          "text-(--accent-text) before:border-(--accent-text) before:bg-(--accent-soft)",
                      )}
                      size="sm"
                    >
                      {rank === 0 ? t.full.unknownRank : t.full.star(rank)}
                    </FilterChip>
                  ),
                )}
                <SearchBox
                  value={query}
                  onChange={value => {
                    setQuery(value)
                    setPage(0)
                  }}
                  label={t.full.search}
                  className="ml-auto"
                />
              </div>
              <div className="max-h-[470px] overflow-y-auto rounded-[12px] border border-(--separator)">
                <table className="w-full border-collapse text-[13px] tabular">
                  <thead>
                    <tr>
                      {(["time", "item", "pity", "banner"] as const).map(column => (
                        <th
                          key={column}
                          scope="col"
                          className={cn(
                            HEADER_CELL,
                            "sticky top-0 z-1 bg-overlay",
                            column === "pity" && "w-[240px]",
                          )}
                        >
                          {t.full.columns[column]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(shownPage * PAGE_SIZE, (shownPage + 1) * PAGE_SIZE).map(row => (
                      <Row key={row.pull.id} pull={row.pull} item={row.item} />
                    ))}
                  </tbody>
                </table>
                {rows.length === 0 && (
                  <EmptyLine
                    action={
                      <ClearFilters
                        onPress={() => {
                          useWishViewsStore.getState().resetRecords()
                          setPage(0)
                        }}
                      />
                    }
                    className="justify-center px-3 py-6"
                  >
                    {t.full.none}
                  </EmptyLine>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-muted">
                <span className="tabular">{t.full.foot(rows.length)}</span>
                <span className="ml-auto">
                  <Pager page={shownPage} pages={pages} onPage={setPage} inDialog />
                </span>
              </div>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button slot="close" variant="tertiary">
                {t.full.close}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  )
}

function Row({ pull, item }: { pull: Pull; item: ReturnType<typeof itemView> }) {
  const of = pull.rank === 5 ? HARD_PITY[pull.pool] : 10
  const banner = bannerOf(pull)
  const edit = radianceEdit(pull)
  return (
    <tr className="group border-(--separator) border-t">
      <td className="whitespace-nowrap px-3 py-1.5 text-muted">
        <Tip
          content={`${formatDateTime(pull.time).slice(0, 10)} ${formatTimeWithSeconds(pull.time)}`}
        >
          {formatDateTime(pull.time)}
        </Tip>
      </td>
      <td className="px-3 py-1.5">
        <span className="flex items-center gap-2">
          <GameIcon
            icon={item.icon}
            label={item.name}
            className={cn("size-7 rounded-[6px] text-[11px]", iconTone(pull.rank))}
          />
          <span>{item.name}</span>
          {markOf(pull.tag) && <PullTagCell pull={pull} />}
          {edit && <RadianceEdit pull={pull} name={item.name} edit={edit} />}
        </span>
      </td>
      <td className="px-3 py-1.5">
        {pull.rank >= 4 && (
          <span className="flex items-center gap-2">
            <span
              aria-hidden
              className="h-2 flex-1 overflow-hidden rounded-full bg-surface-secondary"
            >
              <span
                className={cn(
                  "block h-2 rounded-full",
                  pull.rank === 5 ? LUCK_BARS[luckOf(pull.pity, of)] : "bg-(--purple-fg)",
                )}
                style={{ width: `${Math.min(100, (pull.pity / of) * 100)}%` }}
              />
            </span>
            <span className={cn("w-6 text-right", pull.rank === 5 && "font-semibold")}>
              {pull.pity}
            </span>
          </span>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-1.5">
        {banner ? `${banner.name} · ` : ""}
        <span className="text-muted">{t.pools[pull.pool]}</span>
      </td>
    </tr>
  )
}

/** A five-star's mark, UP or Capturing Radiance as on the pool cards; a tip says the user changed it, or who gave Capturing Radiance. */
function PullTagCell({ pull }: { pull: Pull }) {
  const manual = pull.radiance === "marked" || pull.radiance === "unmarked"
  const tag = <PullTag tag={pull.tag} manual={manual} />
  const lock = radianceLock(pull)
  const said = manual
    ? t.tagNotes.manual
    : pull.tag !== "radiance"
      ? undefined
      : pull.radiance === "game"
        ? t.tagNotes.radianceGame
        : t.tagNotes.radiance
  const why = lock && t.tagNotes.locks[lock]
  const note = said && why ? `${said} · ${why}` : (said ?? why)
  if (!note) return tag
  return (
    <Tip content={note} tabIndex={0} className="flex">
      {tag}
    </Tip>
  )
}

const EDIT_LABELS = {
  mark: t.full.markRadiance,
  unmark: t.full.markWon,
  restore: t.full.restoreRadiance,
} as const

type EditProps = { pull: Pull; name: string; edit: RadianceEditKind }

/** Changes whether a five-star was won by Capturing Radiance, after asking; shown on the row's hover, and always once changed, to restore the calculated tag. */
function RadianceEdit({ pull, name, edit }: EditProps) {
  const label = EDIT_LABELS[edit]
  const Icon = edit === "restore" ? RotateCcw : Sparkles
  return (
    <Tip content={label} className="flex">
      <Button
        variant="ghost"
        isIconOnly
        aria-label={label}
        onPress={() =>
          useWishViewsStore.getState().askRadiance({ id: pull.id, name, time: pull.time, edit })
        }
        className={cn(
          "btn-s min-w-0 transition-opacity motion-reduce:transition-none",
          edit !== "restore" &&
            "opacity-0 focus-visible:opacity-100 group-hover:opacity-100 data-[focus-visible=true]:opacity-100",
        )}
      >
        {/* Sized by class: the button sets its icons to 16 px. */}
        <Icon aria-hidden className="size-3.5" />
      </Button>
    </Tip>
  )
}
