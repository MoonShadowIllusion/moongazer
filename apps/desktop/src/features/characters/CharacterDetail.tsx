// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { Shirt } from "lucide-react"
import { useMemo } from "react"
import { Notice, type NoticeTone } from "@/components/Notice"
import { Segmented } from "@/components/Segmented"
import { TabFrame } from "@/components/TabFrame"
import type { Account } from "@/domain/account"
import { artifactMarks } from "@/domain/artifactMark"
import { wielderKey } from "@/domain/builds"
import { weightsOf } from "@/domain/gear"
import type { Character } from "@/domain/good"
import { travelerGains } from "@/domain/travelerGains"
import { useEmptyBody } from "@/features/overview/emptyBody"
import { text } from "@/i18n"
import { navigate } from "@/lib/route"
import { useCurrentAccount, usePreviousAccount } from "@/stores/accountStore"
import { DETAIL_VIEWS, useCharacterListStore } from "@/stores/characterListStore"
import { useGearViewStore } from "@/stores/gearViewStore"
import { useSnapshotStore } from "@/stores/snapshotStore"
import { useGear } from "@/stores/useGear"
import { ArtifactsSummary } from "./ArtifactsSummary"
import { ArtifactsView } from "./ArtifactsView"
import { ChangesCard } from "./ChangesCard"
import { CharacterRail } from "./CharacterRail"
import { cardInfos } from "./cardInfo"
import { characterChanges } from "./changes"
import { DetailHeader } from "./DetailHeader"
import { comparedAccount, detailOrder, neighbors } from "./detail"
import { useFriendships } from "./friendship"
import { InfoCard } from "./InfoCard"
import { shownSet } from "./order"
import { PlanButton } from "./PlanButton"
import { StatsCard } from "./StatsCard"
import { ConstellationCard, TalentsCard } from "./TalentCards"
import { WeaponCard } from "./WeaponCard"
import { WishesCard } from "./WishesCard"

const t = text.characterDetail

/**
 * One character's details, as in the design: the way back and the previous
 * and next buttons on top; below, the list as a column of avatars beside the
 * character's cards. Blocks are direct children of the page's root so they
 * rise in one after another.
 */
export function CharacterDetail({ characterKey }: { characterKey: string }) {
  const snapshots = useSnapshotStore(s => s.snapshots)
  const loadError = useSnapshotStore(s => s.loadError)
  const emptyBody = useEmptyBody()
  const { snapshot, entry, account } = useCurrentAccount()
  const compared = comparedAccount(usePreviousAccount())

  const character = account?.characters.find(c => c.key === characterKey)
  let notice: { title: string; detail?: string; tone?: NoticeTone } | undefined
  if (loadError && !snapshots) {
    notice = { title: text.overview.loadFailed, detail: loadError, tone: "err" }
  } else if (snapshots?.length === 0) {
    notice = { title: text.overview.emptyTitle, detail: emptyBody }
  } else if (snapshot && (!snapshot.hasRaw || entry?.status === "summaryOnly")) {
    notice = { title: text.snapshot.summaryOnly }
  } else if (entry?.status === "failed") {
    notice = { title: text.snapshot.loadFailed, detail: entry.message, tone: "err" }
  } else if (account && !character) {
    notice = { title: text.characterDetail.notFound(characterKey) }
  }

  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-4 p-6">
      {account && character ? (
        <Detail
          account={account}
          uid={snapshot?.uid ?? undefined}
          character={character}
          previous={compared}
        />
      ) : (
        <>
          <DetailHeader />
          {notice && <Notice title={notice.title} detail={notice.detail} tone={notice.tone} />}
        </>
      )}
    </div>
  )
}

type Props = {
  account: Account
  uid: number | undefined
  character: Character
  /** The account to compare with; undefined while it is read, null when there is none. */
  previous: Account | null | undefined
}

const ID_BASE = "character-detail"

function Detail({ account, uid, character, previous }: Props) {
  const view = useCharacterListStore(s => s.detailView)
  const element = useCharacterListStore(s => s.element)
  const rarity = useCharacterListStore(s => s.rarity)
  const picked = useCharacterListStore(s => s.set)
  const query = useCharacterListStore(s => s.query)
  const sort = useCharacterListStore(s => s.sort)
  const { key } = character
  const gear = useGear()
  const infos = useMemo(() => cardInfos(account, gear), [account, gear])
  const friendships = useFriendships(account)
  const set = shownSet(infos, picked)
  const order = detailOrder(account.characters, { element, rarity, set, query, sort }, infos, key)
  const wielder = wielderKey(key)
  const weapon = account.weapons.find(w => w.location === wielder)
  const artifacts = account.artifacts.filter(a => a.location === wielder)
  const marks = artifactMarks(character, weapon, artifacts, weightsOf(gear, key))
  const gains = wielder === "Traveler" ? travelerGains(account) : undefined
  const changes = previous && characterChanges(account, previous, key)

  return (
    <>
      <DetailHeader
        order={neighbors(
          order.map(c => c.key),
          key,
        )}
      />
      <div className="flex flex-wrap items-start gap-4">
        <CharacterRail characters={order} selected={key} />
        {/* Keyed, so each character's cards are new and rise in through the
            page's entrance styles. Those move the glass panels themselves:
            opacity on an ancestor would cut them off from the glow behind. */}
        <div key={key} className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
          <InfoCard
            character={character}
            info={account.characterInfo.get(key)}
            friendship={friendships.get(key)}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              mode="tab"
              idBase={ID_BASE}
              label={t.viewLabel}
              value={view}
              options={DETAIL_VIEWS.map(value => ({ value, label: t.views[value] }))}
              onPick={useCharacterListStore.getState().setDetailView}
            />
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {marks && artifacts.length > 0 && (
                <Button
                  variant="tertiary"
                  size="sm"
                  onPress={() => {
                    useGearViewStore.getState().showSolo(key)
                    navigate("gear")
                  }}
                >
                  <Shirt aria-hidden size={15} />
                  {t.openGear}
                </Button>
              )}
              {uid !== undefined && <PlanButton account={account} uid={uid} characterKey={key} />}
            </div>
          </div>
          <TabFrame
            value={view}
            order={DETAIL_VIEWS}
            idBase={ID_BASE}
            render={of =>
              of === "overview" ? (
                <div className="flex flex-wrap items-start gap-4">
                  <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-4">
                    <ConstellationCard character={character} />
                    <TalentsCard character={character} />
                    {uid !== undefined && <WishesCard uid={uid} characterKey={key} />}
                  </div>
                  <div className="flex min-w-0 flex-[1.5_1_480px] flex-col gap-4">
                    <StatsCard
                      character={character}
                      weapon={weapon}
                      artifacts={artifacts}
                      gains={gains}
                    />
                    <WeaponCard weapon={weapon} />
                    <ArtifactsSummary artifacts={artifacts} marks={marks} />
                    {changes !== undefined && <ChangesCard changes={changes} />}
                  </div>
                </div>
              ) : (
                <ArtifactsView characterKey={key} artifacts={artifacts} marks={marks} />
              )
            }
          />
        </div>
      </div>
    </>
  )
}
