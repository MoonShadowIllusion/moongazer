// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { LoaderCircle } from "lucide-react"
import { useCallback, useMemo, useState } from "react"
import { Notice } from "@/components/Notice"
import { Tip } from "@/components/Tip"
import {
  POOLS,
  type PoolKey,
  type PoolSummary,
  pullsByPool,
  type WishRecord,
} from "@/domain/wishes"
import { text } from "@/i18n"
import { toBackendError } from "@/lib/backend"
import { revealFile } from "@/lib/backend/wishes"
import { cn } from "@/lib/cn"
import { formatDateTime, formatMonthDay, formatTime, shownUid } from "@/lib/format"
import { navigate } from "@/lib/route"
import { useAppearanceStore } from "@/stores/appearanceStore"
import { useWishStore, type WishNotice } from "@/stores/wishStore"
import { FullRecords } from "./FullRecords"
import { poolHidden } from "./items"
import { PoolDeck } from "./PoolDeck"
import { PoolDisplay } from "./PoolDisplay"
import { type CardKey, poolCard, ugcCards } from "./poolCards"
import { RadianceDialog } from "./RadianceDialog"
import { ReadMenu } from "./ReadMenu"
import { cancelRead, WaitText } from "./ReadProgress"
import { ShareButton } from "./ShareDialog"

const t = text.wishes

type Props = {
  uid: number
  name: string
  records: readonly WishRecord[]
  pools: readonly PoolSummary[]
}

/** The records: each pool's card in a stack, with the view's buttons above them. */
export function RecordsView({ uid, name, records, pools }: Props) {
  const hideEmpty = useWishStore(s => s.hideEmpty)
  const hideNovice = useWishStore(s => s.hideNovice)
  const ugc = useWishStore(s => s.ugc)
  const [full, setFull] = useState<PoolKey | "all" | null>(null)
  const shown = pools.filter(pool => !poolHidden(pool, hideEmpty, hideNovice))
  const cards = useMemo(() => {
    const pulls = pullsByPool(records)
    const genshin = pools
      .filter(pool => !poolHidden(pool, hideEmpty, hideNovice))
      .map(pool => poolCard(pool, pulls[pool.key]))
    return [...genshin, ...ugcCards(ugc, hideEmpty)]
  }, [records, pools, hideEmpty, hideNovice, ugc])
  const onFull = useCallback((key: CardKey) => {
    const pool = POOLS.find(p => p === key)
    if (pool) setFull(pool)
  }, [])
  return (
    <>
      <RecordsNotice uid={uid} />
      <PoolDeck
        cards={cards}
        onFull={onFull}
        tools={
          <>
            <PoolDisplay pools={pools} ugc={ugc} uid={uid} name={name} records={records} />
            <ShareButton uid={uid} records={records} ugc={ugc} />
            <ReadMenu uid={uid} />
          </>
        }
      />
      <FullRecords
        pool={full}
        name={name}
        records={records}
        shown={shown.map(pool => pool.key)}
        onPool={setFull}
        onClose={() => setFull(null)}
      />
      <RadianceDialog />
    </>
  )
}

export const DOT = (
  <span aria-hidden className="flex-none whitespace-pre">
    {" · "}
  </span>
)
const LINK = "flex-none cursor-pointer text-(--accent-text) hover:underline"

/**
 * After the count under the title: the wishes the game's history lacks yet and when it was last
 * read, or that reading is off; with a read under way, how it goes and Cancel. The rest is in tips.
 */
export function ReadStatus({ uid }: { uid: number }) {
  const autoRead = useWishStore(s => s.autoRead)
  const readAt = useWishStore(s => s.readAt)
  const progress = useWishStore(s => s.progress)
  const live = useWishStore(s => s.records.filter(record => record.live).length)
  if (autoRead === null) return null
  // A link's account is 0 until its first records come.
  if (progress && (progress.uid === uid || progress.uid === 0)) {
    const { banners, wait } = progress
    const at = Math.min(banners.filter(banner => banner.done).length + 1, banners.length)
    const held = wait !== null && wait.kind !== "start"
    return (
      <>
        {DOT}
        {/* Cancel and the spinner always fit; the text gives way. */}
        <div role="status" className="flex min-w-3.5 items-center gap-1.5 text-foreground">
          <LoaderCircle
            aria-hidden
            size={14}
            className="flex-none animate-spin motion-reduce:animate-none"
          />
          <Tip
            content={held && <WaitText wait={wait} />}
            className={cn("truncate", held && "text-(--warn)")}
            tabIndex={held ? 0 : undefined}
          >
            {wait ? <WaitText wait={wait} short /> : t.autoRead.short.reading(at, banners.length)}
          </Tip>
        </div>
        {DOT}
        <button
          type="button"
          aria-label={t.autoRead.cancelLabel}
          onClick={cancelRead}
          className={LINK}
        >
          {t.autoRead.cancel}
        </button>
      </>
    )
  }
  return (
    <>
      {live > 0 && (
        <>
          {DOT}
          <Tip content={t.autoRead.liveHint} className="flex-none" tabIndex={0}>
            {t.autoRead.live(live)}
          </Tip>
        </>
      )}
      {DOT}
      {autoRead ? (
        <Tip
          content={
            readAt === null
              ? t.autoRead.hint
              : `${t.autoRead.last(formatDateTime(readAt))}\n${t.autoRead.hint}`
          }
          className="truncate"
          tabIndex={0}
        >
          {readAt === null
            ? t.autoRead.never
            : t.autoRead.last(`${formatMonthDay(readAt)} ${formatTime(readAt)}`)}
        </Tip>
      ) : (
        <>
          <span className="truncate">{t.autoRead.off}</span>
          {DOT}
          <button type="button" onClick={() => navigate("settings", "wishes")} className={LINK}>
            {t.autoRead.turnOn}
          </button>
        </>
      )}
    </>
  )
}

/** What an import, export or refiling just did, till closed. */
export function RecordsNotice({ uid }: { uid: number }) {
  const notice = useWishStore(s => s.notice)
  const masked = useAppearanceStore(s => s.maskUid)
  if (!notice) return null
  const [first, ...rest] = noticeLines(notice, uid, masked)
  return (
    <Notice
      tone={notice.kind === "error" ? "err" : "ok"}
      title={first}
      detail={rest.length > 0 ? t.notice.rest(rest) : undefined}
      actions={
        notice.kind === "export" ? (
          <Button
            size="sm"
            variant="tertiary"
            onPress={() => void revealFile(notice.path).catch(() => {})}
          >
            {t.notice.reveal}
          </Button>
        ) : (
          notice.kind === "import" && notice.misfiled > 0 && <FixButton />
        )
      }
      onClose={() => useWishStore.getState().setNotice(null)}
    />
  )
}

/** Moves the records the import found on the wrong character banner to the right one. */
function FixButton() {
  const [busy, setBusy] = useState(false)
  const fix = async () => {
    setBusy(true)
    const store = useWishStore.getState()
    try {
      store.setNotice({ kind: "refiled", count: await store.refile() })
    } catch (error) {
      store.setNotice({
        kind: "error",
        message: text.withReason(t.notice.refileFailed, toBackendError(error).message),
      })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button size="sm" variant="tertiary" isDisabled={busy} onPress={() => void fix()}>
      {t.notice.fix}
    </Button>
  )
}

function noticeLines(notice: WishNotice, uid: number, masked: boolean): string[] {
  switch (notice.kind) {
    case "import": {
      const lines: string[] = []
      for (const result of notice.results) {
        const ugc = result.ugcAdded + result.ugcKnown
        if (result.uid !== uid) {
          lines.push(
            t.notice.importedOther(shownUid(result.uid, masked), result.added + result.ugcAdded),
          )
          continue
        }
        if (ugc > 0) lines.unshift(t.notice.importedUgc(result.ugcAdded, result.ugcKnown))
        // A file of Miliastra Wonderland's records alone has no line of its own.
        if (result.added + result.known > 0 || ugc === 0) {
          lines.unshift(t.notice.imported(result.added, result.known))
        }
      }
      const unknown = notice.results.reduce((sum, r) => sum + r.unknownItems, 0)
      const otherBanners = notice.results.reduce((sum, r) => sum + r.otherBanners, 0)
      const unreadable = notice.results.reduce((sum, r) => sum + r.unreadable, 0)
      if (unknown > 0) lines.push(t.notice.unknownItems(unknown))
      if (otherBanners > 0) lines.push(t.notice.otherBanners(otherBanners))
      if (unreadable > 0) lines.push(t.notice.unreadable(unreadable))
      if (notice.results.some(r => r.gap)) lines.push(t.notice.gap)
      if (notice.misfiled > 0) lines.push(t.notice.misfiled(notice.misfiled))
      return lines
    }
    case "refiled":
      return [t.notice.refiled(notice.count)]
    case "export": {
      const file = notice.path.split(/[\\/]/).at(-1) ?? notice.path
      return [t.notice.exported(notice.count, file)]
    }
    case "error":
      return [notice.message]
  }
}
