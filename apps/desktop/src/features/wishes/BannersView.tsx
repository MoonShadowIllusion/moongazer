// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { useMemo, useState } from "react"
import { CheckboxField } from "@/components/CheckboxField"
import { ClearFilters, EmptyState } from "@/components/EmptyState"
import { FilterChip } from "@/components/FilterChip"
import { GameIcon } from "@/components/GameIcon"
import { iconTone } from "@/components/RarityChip"
import { ShownCount } from "@/components/ShownCount"
import { Tag } from "@/components/Tag"
import { Tip } from "@/components/Tip"
import { CHINA, serverMonthDay } from "@/domain/gameTime"
import { type BannerPulls, bannerPulls, poolOf, type WishRecord } from "@/domain/wishes"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatNumber } from "@/lib/format"
import { type BannerFilter, useWishViewsStore } from "@/stores/wishViewsStore"
import { itemView } from "./items"
import { PullTag } from "./PullTag"
import { PullTip } from "./PullTip"

const t = text.wishes.banners
const FILTERS: readonly BannerFilter[] = ["all", "character", "weapon", "chronicled"]
/** A half's banners in this order. */
const TYPE_ORDER = [301, 400, 302, 500]
/** Versions shown before "show earlier versions". */
const FIRST_VERSIONS = 3
/** The chronicled wish's featured five-stars shown on its row; the rest are behind "+N". */
const CHRONICLED_SHOWN = 4

type Version = { version: string; banners: BannerPulls[] }

/** The event banners by version, newest first: what was featured, and how each went for the account. */
export function BannersView({ records }: { records: readonly WishRecord[] }) {
  const filter = useWishViewsStore(s => s.bannerFilter)
  const only = useWishViewsStore(s => s.onlyPulled)
  // Collapses again when the view is left, unlike the filters.
  const [all, setAll] = useState(false)
  const { setBannerFilter, setOnlyPulled } = useWishViewsStore.getState()
  const versions = useMemo(() => {
    const list: Version[] = []
    for (const banner of bannerPulls(records)) {
      const last = list.at(-1)
      if (last?.version === banner.banner.version) last.banners.push(banner)
      else list.push({ version: banner.banner.version, banners: [banner] })
    }
    return list
  }, [records])
  const shown = all ? versions : versions.slice(0, FIRST_VERSIONS)
  const keep = (b: BannerPulls) =>
    (filter === "all" || poolOf(b.banner.type) === filter) && (!only || b.pulls > 0)
  const visible = shown.filter(v => v.banners.some(keep))
  const earlier = versions.slice(FIRST_VERSIONS)
  const count = (list: readonly Version[], kept: (b: BannerPulls) => boolean) =>
    list.reduce((sum, v) => sum + v.banners.filter(kept).length, 0)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto flex flex-wrap gap-1.5">
          {FILTERS.map(f => (
            <FilterChip key={f} pressed={filter === f} onPress={() => setBannerFilter(f)}>
              {t.filters[f]}
            </FilterChip>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <CheckboxField checked={only} label={t.onlyPulled} onChange={setOnlyPulled} />
          <ShownCount
            shown={count(shown, keep)}
            total={count(versions, () => true)}
            format={t.shown}
          />
        </div>
      </div>
      {visible.map(v => (
        <VersionBlock key={v.version} version={v} keep={keep} />
      ))}
      {visible.length === 0 && (
        <EmptyState action={<ClearFilters onPress={useWishViewsStore.getState().resetBanners} />}>
          {!all && earlier.length > 0 ? t.emptyRecent : t.empty}
        </EmptyState>
      )}
      {!all && earlier.length > 0 && (
        <Button variant="outline" onPress={() => setAll(true)} className="self-center">
          {t.more(earlier[0]?.version ?? "", earlier.at(-1)?.version ?? "")}
        </Button>
      )}
    </div>
  )
}

function VersionBlock({ version, keep }: { version: Version; keep: (b: BannerPulls) => boolean }) {
  const pulls = version.banners.reduce((sum, b) => sum + b.pulls, 0)
  const fives = version.banners.reduce((sum, b) => sum + b.fives.length, 0)
  const ups = version.banners.reduce(
    (sum, b) => sum + b.fives.filter(f => b.banner.up5.includes(f.itemId)).length,
    0,
  )
  // Halves by their start, newest first; 1.3 had a third run, shown as a second half.
  const halves: BannerPulls[][] = []
  for (const banner of version.banners.filter(keep)) {
    const half = halves.find(h => h[0]?.banner.phase === banner.banner.phase)
    if (half) half.push(banner)
    else halves.push([banner])
  }
  for (const half of halves) {
    half.sort((a, b) => TYPE_ORDER.indexOf(a.banner.type) - TYPE_ORDER.indexOf(b.banner.type))
  }
  // One grid for the version, its rows on it, so the columns line up through both halves.
  return (
    <section aria-label={t.version(version.version)} className="@container">
      <div className="grid grid-cols-[minmax(11rem,max-content)_max-content_max-content_minmax(0,1fr)] gap-x-4 gap-y-2">
        <div className="col-span-full flex flex-wrap items-baseline gap-x-3 gap-y-1 border-(--separator) border-b pb-1.5">
          <b className="font-semibold text-[24px] leading-[1.1] tabular">{version.version}</b>
          <span className="text-[13px] text-muted tabular">{t.sum(pulls, fives, ups)}</span>
        </div>
        {halves.map(half => {
          const first = half[0]?.banner
          if (!first) return null
          return [
            <span key={first.phase} className="col-span-full mt-1 text-[12px] text-muted tabular">
              {t.phase(
                first.phase >= 2,
                serverMonthDay(first.from, CHINA),
                serverMonthDay(first.to, CHINA),
              )}
            </span>,
            ...half.map(b => <BannerRow key={`${b.banner.type}-${b.banner.from}`} pulls={b} />),
          ]
        })}
      </div>
    </section>
  )
}

/** A featured item's icon, with its name on hover. */
function UpIcon({
  id,
  five = false,
  className,
}: {
  id: number
  five?: boolean
  className: string
}) {
  const { name, icon } = itemView(id)
  return (
    <Tip content={five ? t.up5(name) : t.up4(name)} className="contents">
      <GameIcon icon={icon} label={name} className={cn(className, iconTone(five ? 5 : 4))} />
    </Tip>
  )
}

const UP5 = "size-[40px] rounded-[8px]"
const UP4 = "size-[28px] rounded-[6px] text-[11px]"

/** What a banner featured; the chronicled wish's many items mostly behind "+N". */
function Featured({ banner, chronicled }: { banner: BannerPulls["banner"]; chronicled: boolean }) {
  const fives = chronicled ? banner.up5.slice(0, CHRONICLED_SHOWN) : banner.up5
  const fours = chronicled ? [] : banner.up4
  const rest = chronicled ? banner.up5.length - fives.length + banner.up4.length : 0
  return (
    <div className="flex items-center gap-1.5">
      {fives.map(id => (
        <UpIcon key={id} id={id} five className={UP5} />
      ))}
      {fours.length > 0 && (
        <span aria-hidden className="mx-1 h-6 w-px flex-none bg-(--separator)" />
      )}
      {fours.map(id => (
        <UpIcon key={id} id={id} className={UP4} />
      ))}
      {rest > 0 && (
        <Tip
          content={<ChronicledTip banner={banner} />}
          bubbleClassName="max-w-[340px] gap-2"
          className="flex h-7 items-center rounded-[6px] bg-surface-secondary px-2 text-[12px] text-muted tabular"
        >
          +{rest}
        </Tip>
      )}
    </div>
  )
}

/** Every item the chronicled wish featured, five-stars then four-stars. */
function ChronicledTip({ banner }: { banner: BannerPulls["banner"] }) {
  return (
    <>
      <span className="text-muted">{t.featured(banner.up5.length, banner.up4.length)}</span>
      {([5, 4] as const).map(rank => (
        <span key={rank} className="flex flex-wrap gap-1">
          {(rank === 5 ? banner.up5 : banner.up4).map(id => {
            const { name, icon } = itemView(id)
            return (
              <GameIcon
                key={id}
                icon={icon}
                label={name}
                className={cn("size-[26px] rounded-[6px] text-[10px]", iconTone(rank))}
              />
            )
          })}
        </span>
      ))}
    </>
  )
}

function BannerRow({ pulls: b }: { pulls: BannerPulls }) {
  const pool = poolOf(b.banner.type)
  const result = b.gotUp ? "got" : b.pulls > 0 ? "missed" : "none"
  return (
    <article
      aria-label={b.banner.name}
      className={cn(
        "glass col-span-full grid grid-cols-subgrid items-center gap-y-2 rounded-[12px] border border-border bg-surface px-3 py-2 transition-opacity motion-reduce:transition-none",
        b.pulls === 0 && "opacity-55",
      )}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="flex items-center gap-2 text-[12px] text-muted">
          {pool ? text.wishes.pools[pool] : ""}
          <Tag tone="ok" outline={result === "missed"} plain={result === "none"}>
            {t.result[result]}
          </Tag>
        </span>
        <b className="font-semibold text-[16px] leading-[1.35]">{b.banner.name}</b>
      </div>
      <Featured banner={b.banner} chronicled={pool === "chronicled"} />
      {b.pulls > 0 ? (
        <>
          <span className="flex flex-col">
            <span className="font-semibold text-[20px] leading-[1.2] tabular">
              {formatNumber(b.pulls)}
              <span className="font-normal text-[12px] text-muted">
                {" "}
                {text.wishes.row.pulls(b.pulls)}
              </span>
            </span>
            <span className="text-[11px] text-muted tabular">{t.fours(b.fours)}</span>
          </span>
          <Got pulls={b} />
        </>
      ) : null}
    </article>
  )
}

/** The five-stars got on the banner, then its four-stars by item. */
function Got({ pulls: b }: { pulls: BannerPulls }) {
  return (
    <div className="@max-[52rem]:col-span-full flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {b.fives.map(pull => {
          const { name, icon } = itemView(pull.itemId, pull.name)
          return (
            <Tip
              key={pull.id}
              content={<PullTip name={name} time={pull.time} />}
              className="flex items-center gap-1.5"
            >
              <GameIcon
                icon={icon}
                label={name}
                className={cn("size-[34px] rounded-[8px]", iconTone(5))}
              />
              <span className="flex flex-col items-start leading-[1.25]">
                <span className="text-[12px] tabular">
                  {name} · {pull.pity}
                </span>
                <PullTag tag={pull.tag} small={false} />
              </span>
            </Tip>
          )
        })}
        {b.fives.length === 0 && (
          <span className="text-[12px] text-muted">
            {b.carried > 0 ? t.carried(b.carried) : t.noFive}
          </span>
        )}
      </div>
      {b.fourItems.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {b.fourItems.map(item => {
            const { name, icon } = itemView(item.itemId, item.name)
            return (
              <Tip
                key={item.itemId}
                content={t.four(name, item.count, item.up)}
                className="relative"
              >
                <GameIcon
                  icon={icon}
                  label={name}
                  className={cn(
                    "size-[30px] rounded-[6px] text-[11px]",
                    iconTone(4),
                    item.up && "outline-2 outline-(--accent) outline-offset-1",
                  )}
                />
                {/* The count on the icon's corner, as the game marks a stack. */}
                <b className="absolute right-0 bottom-0 min-w-3.5 rounded-tl-[6px] rounded-br-[6px] bg-[rgb(0_0_0/0.62)] px-0.5 text-center font-semibold text-[10px] text-white leading-[13px] tabular">
                  {item.count}
                </b>
              </Tip>
            )
          })}
        </div>
      )}
    </div>
  )
}
