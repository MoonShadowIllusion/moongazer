// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useEffect } from "react"
import { EmptyState } from "@/components/EmptyState"
import { Notice } from "@/components/Notice"
import { PageHeader } from "@/components/PageHeader"
import { Segmented } from "@/components/Segmented"
import { SnapshotLine } from "@/components/SnapshotLine"
import { TabFrame } from "@/components/TabFrame"
import { Tag } from "@/components/Tag"
import type { Account } from "@/domain/account"
import { useEmptyBody } from "@/features/overview/emptyBody"
import { text } from "@/i18n"
import { formatNumber } from "@/lib/format"
import { useCurrentAccount } from "@/stores/accountStore"
import { useGearSeedStore } from "@/stores/gearSeedStore"
import { useGearSoloStore } from "@/stores/gearSoloStore"
import { useGearStore } from "@/stores/gearStore"
import { GEAR_VIEWS, useGearViewStore } from "@/stores/gearViewStore"
import { usePublicIndex } from "@/stores/publicDataStore"
import { useSnapshotStore } from "@/stores/snapshotStore"
import { useGear } from "@/stores/useGear"
import { BuildsView } from "./BuildsView"
import { ExperimentalDialog } from "./ExperimentalDialog"
import { PartyView } from "./PartyView"
import { SeedsView } from "./SeedsView"
import { SoloView } from "./SoloView"
import { TeamView } from "./TeamView"
import { TidyView } from "./TidyView"
import { useSteadyAccount } from "./useSteadyAccount"

const t = text.gear
const ID_BASE = "gear"

/**
 * The gear page: the header, its tabs on the right. One character's best
 * artifacts, every character's, a party's, the builds they are geared by, the artifacts worth
 * levelling for one, and which artifacts to keep.
 */
export function GearPage() {
  const snapshots = useSnapshotStore(s => s.snapshots)
  const loadError = useSnapshotStore(s => s.loadError)
  const emptyBody = useEmptyBody()
  const { snapshot, entry, account: current } = useCurrentAccount()
  const account = useSteadyAccount(current)
  usePublicIndex("gear", account !== undefined)
  const gear = useGear()
  const error = useGearStore(s => s.error)
  const saveError = useGearStore(s => s.saveError)
  const view = useGearViewStore(s => s.view)
  // The tabs only once there are artifacts to work with.
  const ready = account !== undefined && account.artifacts.length > 0
  const owner = String(snapshot?.uid ?? `snapshot ${snapshot?.id}`)
  // Here, not in the tabs that show it: one tab leaves after the next has asked.
  const solo = view === "solo" || view === "team" || view === "builds"
  useEffect(() => {
    if (!solo) return
    return () => useGearSoloStore.getState().stop()
  }, [solo])
  const seeds = view === "seeds" || view === "tidy"
  useEffect(() => {
    if (!seeds) return
    return () => useGearSeedStore.getState().stop()
  }, [seeds])
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t.title}
        extra={<Tag tone="warn">{t.experimental.tag}</Tag>}
        sub={
          account && snapshot && <SnapshotLine snapshot={snapshot} parts={[subtitle(account)]} />
        }
        slot={
          ready && (
            <Segmented
              mode="tab"
              idBase={ID_BASE}
              label={t.viewLabel}
              value={view}
              options={GEAR_VIEWS.map(value => ({ value, label: t.views[value] }))}
              onPick={useGearViewStore.getState().setView}
            />
          )
        }
      />
      <ExperimentalDialog />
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
      {snapshot && snapshot.uid === null && <Notice title={t.noUid} />}
      {error && <Notice tone="err" title={t.loadFailed} detail={error} />}
      {saveError && <Notice tone="err" title={t.saveFailed} detail={saveError} />}
      {account &&
        (ready ? (
          <TabFrame
            value={view}
            order={GEAR_VIEWS}
            idBase={ID_BASE}
            panelClassName="flex flex-col gap-4"
            render={of =>
              of === "solo" ? (
                <SoloView account={account} gear={gear} owner={owner} />
              ) : of === "team" ? (
                <TeamView account={account} gear={gear} owner={owner} />
              ) : of === "party" ? (
                <PartyView
                  account={account}
                  gear={gear}
                  owner={owner}
                  parties={current?.parties}
                  currentParty={current?.currentParty}
                />
              ) : of === "seeds" ? (
                <SeedsView account={account} gear={gear} owner={owner} />
              ) : of === "tidy" ? (
                <TidyView
                  key={owner}
                  account={account}
                  gear={gear}
                  owner={owner}
                  uid={snapshot?.uid ?? null}
                />
              ) : (
                <BuildsView account={account} gear={gear} owner={owner} />
              )
            }
          />
        ) : (
          <EmptyState>{t.empty}</EmptyState>
        ))}
    </div>
  )
}

function subtitle({ artifacts }: Account) {
  const equipped = artifacts.filter(artifact => artifact.location !== "").length
  return text.artifacts.summary(formatNumber(equipped), formatNumber(artifacts.length))
}
