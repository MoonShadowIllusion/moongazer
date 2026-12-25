// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useEffect, useMemo, useState } from "react"
import { Notice } from "@/components/Notice"
import { PageHeader } from "@/components/PageHeader"
import { Segmented } from "@/components/Segmented"
import { useSnapshotTime } from "@/components/SnapshotLine"
import { TabFrame } from "@/components/TabFrame"
import { summarizeAll } from "@/domain/wishes"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { navigate, useRoute } from "@/lib/route"
import { useCurrentAccount } from "@/stores/accountStore"
import { useWishStore } from "@/stores/wishStore"
import { BannersView } from "./BannersView"
import { EmptyWishes } from "./EmptyWishes"
import { HistoryView } from "./HistoryView"
import { fateOf } from "./items"
import { DOT, ReadStatus, RecordsNotice, RecordsView } from "./RecordsView"
import { StaleNotice } from "./StaleWishes"
import { SummaryView } from "./SummaryView"
import { WishCalc } from "./WishCalc"
import { useWishAccount } from "./wishAccount"

const t = text.wishes
const ID_BASE = "wishes-view"
const VIEWS = ["records", "summary", "banners", "history", "predict"] as const
type View = (typeof VIEWS)[number]

const isView = (value: string | undefined): value is View => VIEWS.some(v => v === value)

/**
 * The shown account's wish history at #/wishes/<view>: its records by pool,
 * the characters and weapons they hold, the past event banners, every
 * banner's featured items, and what the bag's wishes likely bring. The page stays mounted while others are shown, so
 * it keeps its own view rather than reading the route of whatever page is in
 * front.
 */
export function WishesPage() {
  const route = useRoute()
  const [view, setView] = useState<View>("records")
  const param = route.page === "wishes" ? route.param : undefined
  if (route.page === "wishes" && (isView(param) ? param : "records") !== view) {
    setView(isView(param) ? param : "records")
  }
  const current = useCurrentAccount()
  const { uid, name, snapshot, account } = useWishAccount()
  const records = useWishStore(s => s.records)
  const status = useWishStore(s => s.status)
  const storeUid = useWishStore(s => s.uid)
  const error = useWishStore(s => s.error)
  useEffect(() => {
    if (route.page === "wishes") void useWishStore.getState().refreshUids()
  }, [route.page])
  useEffect(() => {
    if (uid !== null) void useWishStore.getState().load(uid)
  }, [uid])
  const ready = status === "ready" && storeUid === uid && uid !== null
  const pools = useMemo(() => summarizeAll(ready ? records : []), [ready, records])
  // Whose records they are, when the side menu's account does not say it.
  const owner = uid !== current.snapshot?.uid && name
  const bagTime = useSnapshotTime(snapshot)
  const hasRecords = ready && records.length > 0
  const hasUnknownRanks = ready && records.some(record => record.rank === 0)

  return (
    // The history's table takes the height left in the window and scrolls on its own.
    <div
      className={cn(
        "flex flex-col gap-4 p-6",
        (view === "history" || (view === "records" && hasRecords)) && "h-full",
      )}
    >
      {/* The same title in every view; the header's slot holds the tabs, so a view's own buttons
          are in the view. */}
      <PageHeader
        title={t.nav}
        sub={
          uid !== null && (
            <div className="flex min-w-0 items-center overflow-hidden whitespace-nowrap">
              {(view === "records" || view === "summary") && (
                <>
                  {owner && <span className="truncate">{owner}</span>}
                  {owner && ready && DOT}
                  {ready && <span className="flex-none">{t.count(records.length)}</span>}
                  {view === "records" && ready && snapshot && <ReadStatus uid={uid} />}
                </>
              )}
              {view === "predict" && (
                <span className="truncate">
                  {!account ? (
                    t.calc.noBag
                  ) : (
                    <>
                      {bagTime && (
                        <span className={cn(bagTime.old && "text-(--warn)")}>
                          {t.calc.bag(bagTime.at, bagTime.old)}
                        </span>
                      )}
                      {bagTime && " · "}
                      {t.calc.shared}
                    </>
                  )}
                </span>
              )}
              {(view === "banners" || view === "history") && (
                <span className="truncate">{t[view].subtitle}</span>
              )}
            </div>
          )
        }
        slot={
          <Segmented
            mode="tab"
            idBase={ID_BASE}
            label={t.viewLabel}
            value={view}
            options={VIEWS.map(v => ({ value: v, label: t.views[v] }))}
            onPick={v => navigate("wishes", v === "records" ? undefined : v)}
          />
        }
      />
      {uid === null && <Notice title={current.snapshot ? t.noUid : t.noAccount} />}
      {status === "failed" && storeUid === uid && (
        <Notice tone="err" title={t.loadFailed} detail={error ?? ""} />
      )}
      {ready && uid !== null && <StaleNotice uid={uid} />}
      <TabFrame
        value={view}
        order={VIEWS}
        idBase={ID_BASE}
        // Kept while other views are shown, so its targets and edits stay.
        keep={["predict"]}
        className="flex min-h-0 flex-1 flex-col"
        panelClassName="flex min-h-0 flex-1 flex-col gap-4"
        render={shown => (
          <>
            {hasUnknownRanks && (shown === "records" || shown === "predict") && (
              <Notice tone="warn" title={t.rankWarning} />
            )}
            {shown === "records" && ready && !hasRecords && uid !== null && (
              <>
                <RecordsNotice uid={uid} />
                <EmptyWishes uid={uid} />
              </>
            )}
            {shown === "records" && hasRecords && uid !== null && (
              <RecordsView
                key={uid}
                uid={uid}
                name={name ?? String(uid)}
                records={records}
                pools={pools}
              />
            )}
            {shown === "summary" && ready && <SummaryView records={records} />}
            {/* A new account starts it over. */}
            {shown === "predict" && ready && uid !== null && (
              <WishCalc key={uid} pools={pools} account={account} fate={fateOf(pools, account)} />
            )}
            {shown === "banners" && <BannersView records={ready ? records : []} />}
            {shown === "history" && <HistoryView account={account} />}
          </>
        )}
      />
    </div>
  )
}
