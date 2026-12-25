// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import {
  BookOpen,
  CookingPot,
  Disc3,
  Fish,
  type LucideIcon,
  MoonStar,
  ScrollText,
  Sofa,
  Trophy,
} from "lucide-react"
import { useMemo } from "react"
import { Bar } from "@/components/Bar"
import { CARD_CLICK } from "@/components/Panel"
import { RollingNumber } from "@/components/RollingNumber"
import { achievementView } from "@/domain/achievements"
import { anecdoteView } from "@/domain/anecdotes"
import { ARCANA, arcanaView } from "@/domain/arcana"
import { cookingView, SPECIAL_DISHES } from "@/domain/cooking"
import { fishingView } from "@/domain/fishing"
import { COMPANION_PRIMOGEMS, FURNISHING_SETS, furnishingView } from "@/domain/furnishing"
import { BLUEPRINT_TOTAL, codexView } from "@/domain/furnishingCodex"
import { QUEST_KINDS, questView } from "@/domain/quests"
import { SPINCRYSTALS, spincrystalView } from "@/domain/spincrystals"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatNumber } from "@/lib/format"
import { navigate } from "@/lib/route"
import { useCurrentAccount } from "@/stores/accountStore"
import { useCookingListStore } from "@/stores/cookingListStore"
import { useRealmListStore } from "@/stores/realmListStore"
import { TAB_PARTS } from "./FurnishingPage"
import { AccountNotices, PARTS, PageHead } from "./parts"

const t = text.collection

/** A card for each part of the collection, with how far the account is; a card opens its part. */
export function CollectionHome() {
  const { account } = useCurrentAccount()
  const achievements = useMemo(
    () => (account?.achievements ? achievementView(account.achievements) : undefined),
    [account],
  )
  const anecdotes = useMemo(() => (account ? anecdoteView(account) : undefined), [account])
  const furnishings = useMemo(
    () =>
      account?.collections?.furnishingSets !== undefined ? furnishingView(account) : undefined,
    [account],
  )
  const crystals = useMemo(() => (account ? spincrystalView(account) : undefined), [account])
  const recipesShown = useCookingListStore(s => s.shown)
  const cooking = useMemo(
    () => (account ? cookingView(account, recipesShown) : undefined),
    [account, recipesShown],
  )
  const codex = useMemo(() => (account ? codexView(account) : undefined), [account])
  const furnishingTab = useRealmListStore(s => s.tab)
  const fishing = useMemo(() => (account ? fishingView(account) : undefined), [account])
  const arcana = useMemo(() => (account ? arcanaView(account) : undefined), [account])
  const quests = useMemo(() => (account ? questView(account) : undefined), [account])
  const questKinds = QUEST_KINDS.flatMap(kind => {
    const of = quests?.kinds[kind]
    return of ? [{ kind, ...of }] : []
  })
  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-4 p-6">
      <PageHead title={t.title} />
      <AccountNotices />
      {account && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(300px,1fr))] gap-3">
          <PartCard
            icon={Trophy}
            title={text.achievementPage.title}
            part={PARTS.achievements}
            progress={achievements && { done: achievements.done, total: achievements.total }}
            line={
              achievements &&
              t.achievementsLeft(achievements.primogems.total - achievements.primogems.earned)
            }
          />
          <PartCard
            icon={Sofa}
            title={t.furnishing.title}
            part={TAB_PARTS[furnishingTab]}
            progress={
              codex?.learned === undefined
                ? undefined
                : { done: codex.learned, total: BLUEPRINT_TOTAL }
            }
            line={
              furnishings
                ? t.furnishing.line(
                    furnishings.learned,
                    FURNISHING_SETS.length,
                    furnishings.claimable * COMPANION_PRIMOGEMS,
                  )
                : codex?.learned !== undefined
                  ? t.furnishing.setsNotRead
                  : undefined
            }
          />
          <PartCard
            icon={BookOpen}
            title={text.anecdotePage.title}
            part={PARTS.anecdotes}
            progress={anecdotes && { done: anecdotes.recorded, total: anecdotes.total }}
            line={
              anecdotes &&
              t.anecdotesLine(
                anecdotes.seals.earned === undefined
                  ? text.number.missing
                  : formatNumber(anecdotes.seals.earned),
                anecdotes.seals.total,
                text.anecdotePage.fastestShort(anecdotes.fastest.days),
              )
            }
          />
          <PartCard
            icon={ScrollText}
            title={text.questPage.title}
            part={PARTS.quests}
            progress={
              quests && {
                done: questKinds.reduce((sum, k) => sum + k.done, 0),
                total: questKinds.reduce((sum, k) => sum + k.total, 0),
              }
            }
            line={
              quests &&
              questKinds
                .map(
                  k =>
                    `${text.questPage.short[k.kind]}\u00a0${text.questPage.progress(k.done, k.total)}`,
                )
                .join(" · ")
            }
          />
          <PartCard
            icon={MoonStar}
            title={text.arcanaPage.title}
            part={PARTS.arcana}
            progress={arcana && { done: arcana.kinds, total: ARCANA.length }}
            line={arcana && t.arcanaLine(arcana.copies, arcana.copies - arcana.kinds)}
          />
          <PartCard
            icon={Disc3}
            title={text.spincrystalPage.title}
            part={PARTS.spincrystals}
            progress={
              crystals && { done: crystals.placed + crystals.bag, total: SPINCRYSTALS.length }
            }
            line={
              crystals &&
              t.spincrystalLine(
                crystals.realmRead
                  ? formatNumber(crystals.placed)
                  : text.spincrystalPage.notPlacedRead,
                crystals.bag,
              )
            }
          />
          <PartCard
            icon={CookingPot}
            title={text.cookingPage.title}
            part={PARTS.cooking}
            progress={cooking && { done: cooking.learned, total: cooking.rows.length }}
            line={
              cooking &&
              t.cookingLine(
                cooking.mastered,
                cooking.specialsHad === undefined
                  ? text.cookingPage.specialsNotRead
                  : `${formatNumber(cooking.specialsHad)} / ${formatNumber(SPECIAL_DISHES)}`,
              )
            }
          />
          <PartCard
            icon={Fish}
            title={text.fishingPage.title}
            part={PARTS.fishing}
            progress={fishing && { done: fishing.done, total: fishing.rows.length }}
            line={fishing && t.fishingLine(fishing.ready)}
          />
        </div>
      )}
    </div>
  )
}

type Props = {
  icon: LucideIcon
  title: string
  part: string
  /** Missing when the snapshot has none of this part. */
  progress: { done: number; total: number } | undefined
  line: string | undefined
}

function PartCard({ icon: Icon, title, part, progress, line }: Props) {
  return (
    <button
      type="button"
      onClick={() => navigate("collection", part)}
      className={cn(
        "glass flex flex-col gap-2 rounded-[16px] border border-border bg-surface px-4 py-4",
        CARD_CLICK,
      )}
    >
      <span className="flex items-center gap-2">
        <span
          aria-hidden
          className="flex size-9 items-center justify-center rounded-[8px] bg-(--accent-soft) text-(--accent-text)"
        >
          <Icon size={18} />
        </span>
        <span className="font-semibold text-[16px]">{title} ›</span>
      </span>
      {progress ? (
        <>
          <span className="flex items-baseline justify-between tabular">
            <span>
              <b className="text-[20px]">
                <RollingNumber value={progress.done} />
              </b>
              <span className="text-muted"> / {formatNumber(progress.total)}</span>
            </span>
            <span className="text-[13px] text-muted">
              {t.percent(progress.done, progress.total)}
            </span>
          </span>
          <Bar value={progress.total > 0 ? progress.done / progress.total : 0} className="h-1.5" />
          {line && <span className="text-[12px] text-muted tabular">{line}</span>}
        </>
      ) : (
        <>
          <span className="text-[13px] text-muted">{text.snapshot.notRead}</span>
          {line && <span className="text-[12px] text-muted tabular">{line}</span>}
        </>
      )}
    </button>
  )
}
