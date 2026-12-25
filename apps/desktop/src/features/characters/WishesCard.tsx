// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Fragment, useEffect, useMemo, useState } from "react"
import { CardHeader } from "@/components/CardHeader"
import { EmptyLine } from "@/components/EmptyState"
import { Panel } from "@/components/Panel"
import {
  bannerOf,
  HARD_PITY,
  isStandard,
  itemIdOf,
  itemPulls,
  lastFeatured,
  luckOf,
} from "@/domain/wishes"
import { LUCK_TEXT } from "@/features/wishes/items"
import { markOf, PullTag } from "@/features/wishes/PullTag"
import { SummaryPulls } from "@/features/wishes/SummaryPulls"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatDate } from "@/lib/format"
import { useWishStore } from "@/stores/wishStore"

const t = text.wishes
/** The latest pulls listed; the rest are in the dialog. */
const SHOWN = 5

/**
 * When the character was pulled, on which banner and at which pity, newest first, and when it was
 * last featured. Left out for accounts without wish records and for characters no wish gives.
 */
export function WishesCard({ uid, characterKey }: { uid: number; characterKey: string }) {
  const storeUid = useWishStore(s => s.uid)
  const status = useWishStore(s => s.status)
  const error = useWishStore(s => s.error)
  const records = useWishStore(s => s.records)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    void useWishStore.getState().load(uid)
  }, [uid])
  const itemId = itemIdOf("characters", characterKey)
  const pulls = useMemo(
    () => (itemId === undefined ? [] : itemPulls(records, itemId)),
    [records, itemId],
  )
  if (itemId === undefined || storeUid !== uid) return null
  if (status === "failed") {
    return (
      <Panel aria-label={t.character.title} className="gap-1 px-4 py-4">
        <CardHeader title={t.character.title} />
        <p className="text-(--err) text-[13px]">{text.withReason(t.loadFailed, error ?? "")}</p>
      </Panel>
    )
  }
  if (status !== "ready" || records.length === 0) return null
  const featured = lastFeatured(itemId)
  if (pulls.length === 0 && !featured && !isStandard(itemId)) return null
  return (
    <Panel aria-label={t.character.title} className="gap-1 px-4 py-4">
      <CardHeader
        title={t.character.title}
        lead={
          pulls.length > 0 && (
            <span className="text-[12px] text-muted tabular">{t.summary.total(pulls.length)}</span>
          )
        }
      >
        {featured && (
          <span className="text-[12px] text-muted tabular">
            {t.character.lastUp(featured.version, featured.half === 1)}
          </span>
        )}
      </CardHeader>
      {pulls.length === 0 ? (
        <EmptyLine className="px-0">{t.character.none}</EmptyLine>
      ) : (
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1.5 text-[13px] tabular">
          {pulls.slice(0, SHOWN).map(pull => (
            <Fragment key={pull.id}>
              <span className="text-muted">{formatDate(pull.time)}</span>
              <span className="truncate">{bannerOf(pull)?.name || t.pools[pull.pool]}</span>
              <span
                className={cn(
                  "text-right",
                  !markOf(pull.tag) && "col-span-2",
                  pull.rank === 5 && [
                    "font-semibold",
                    LUCK_TEXT[luckOf(pull.pity, HARD_PITY[pull.pool])],
                  ],
                )}
              >
                {t.summary.pity(pull.pity)}
              </span>
              <PullTag tag={pull.tag} small={false} className="justify-self-end" />
            </Fragment>
          ))}
        </div>
      )}
      {pulls.length > SHOWN && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="cursor-pointer self-start pt-1 text-(--accent-text) text-[12px] hover:underline"
        >
          {t.summary.more(pulls.length - SHOWN)}
        </button>
      )}
      <SummaryPulls pulls={open ? pulls : null} onClose={() => setOpen(false)} />
    </Panel>
  )
}
