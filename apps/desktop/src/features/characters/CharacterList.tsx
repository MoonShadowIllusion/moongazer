// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { LayoutGrid, List, type LucideIcon } from "lucide-react"
import { useMemo } from "react"
import { ElementFilter } from "@/components/ElementFilter"
import { ClearFilters, EmptyState } from "@/components/EmptyState"
import { FilterChip } from "@/components/FilterChip"
import { GameIcon } from "@/components/GameIcon"
import { LabeledSelect } from "@/components/LabeledSelect"
import { Notice } from "@/components/Notice"
import { PageHeader } from "@/components/PageHeader"
import { SearchBox } from "@/components/SearchBox"
import { ShownCount } from "@/components/ShownCount"
import { SnapshotLine } from "@/components/SnapshotLine"
import { ViewToggle } from "@/components/ViewToggle"
import type { Account } from "@/domain/account"
import { lookup } from "@/domain/names"
import { useEmptyBody } from "@/features/overview/emptyBody"
import { lang, text } from "@/i18n"
import { formatNumber } from "@/lib/format"
import { useCurrentAccount } from "@/stores/accountStore"
import {
  type CharacterSort,
  type CharacterView,
  useCharacterListStore,
} from "@/stores/characterListStore"
import { useSnapshotStore } from "@/stores/snapshotStore"
import { useGear } from "@/stores/useGear"
import { CharacterCard } from "./CharacterCard"
import { CharacterTable } from "./CharacterTable"
import { cardInfos } from "./cardInfo"
import { useFriendships } from "./friendship"
import { setOptions, shownSet, visibleCharacters } from "./order"

const t = text.characters
const SORTS: readonly CharacterSort[] = ["level", "rarity", "constellation", "mark"]
const VIEWS: readonly { value: CharacterView; label: string; icon: LucideIcon }[] = [
  { value: "cards", label: text.views.cards, icon: LayoutGrid },
  { value: "list", label: text.views.list, icon: List },
]

/**
 * The character list: header, element filter, search, sort and view, then a
 * card or row per character. Blocks are direct children of the page's root so
 * they rise in one after another.
 */
export function CharacterList() {
  const snapshots = useSnapshotStore(s => s.snapshots)
  const loadError = useSnapshotStore(s => s.loadError)
  const emptyBody = useEmptyBody()
  const { snapshot, entry, account } = useCurrentAccount()
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader
        title={t.title}
        sub={
          account &&
          snapshot && (
            <SnapshotLine
              snapshot={snapshot}
              parts={[t.summary(formatNumber(account.characters.length))]}
            />
          )
        }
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
      {account &&
        (account.characters.length === 0 ? (
          <EmptyState>{t.empty}</EmptyState>
        ) : (
          <Characters account={account} />
        ))}
    </div>
  )
}

/** The toolbar and the cards or rows, or a note when the filters leave none. */
function Characters({ account }: { account: Account }) {
  const element = useCharacterListStore(s => s.element)
  const rarity = useCharacterListStore(s => s.rarity)
  const picked = useCharacterListStore(s => s.set)
  const query = useCharacterListStore(s => s.query)
  const sort = useCharacterListStore(s => s.sort)
  const view = useCharacterListStore(s => s.view)
  const gear = useGear()
  const infos = useMemo(() => cardInfos(account, gear), [account, gear])
  const friendships = useFriendships(account)
  const sets = useMemo(() => setOptions(infos), [infos])
  const set = shownSet(infos, picked)
  const shown = useMemo(
    () => visibleCharacters(account.characters, { element, rarity, set, query, sort }, infos),
    [account, infos, element, rarity, set, query, sort],
  )
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <ByElement />
          <RarityFilter />
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          {/* Narrower in Chinese, with the set filter, so the toolbar fits one row at 1280 px. */}
          <SearchBox
            value={query}
            label={t.search}
            onChange={useCharacterListStore.getState().setQuery}
            className={lang === "en" ? undefined : "w-32"}
          />
          <SetFilter sets={sets} value={set} total={account.characters.length} />
          <LabeledSelect
            label={t.sort}
            value={sort}
            options={SORTS.map(option => ({ value: option, label: t.sorts[option] }))}
            onChange={value => {
              const picked = SORTS.find(option => option === value)
              if (picked) useCharacterListStore.getState().setSort(picked)
            }}
          />
          <ViewToggle
            label={text.views.label}
            value={view}
            options={VIEWS}
            onChange={useCharacterListStore.getState().setView}
          />
          <ShownCount shown={shown.length} total={account.characters.length} format={t.shown} />
        </div>
      </div>
      {shown.length === 0 ? (
        <EmptyState action={<ClearFilters onPress={useCharacterListStore.getState().reset} />}>
          {t.none}
        </EmptyState>
      ) : view === "list" ? (
        <CharacterTable characters={shown} infos={infos} friendships={friendships} />
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-3">
          {shown.map(character => {
            const info = infos.get(character.key)
            return (
              info && (
                <CharacterCard
                  key={character.key}
                  character={character}
                  info={info}
                  friendship={friendships.get(character.key)}
                />
              )
            )
          })}
        </div>
      )}
    </>
  )
}

type SetFilterProps = {
  sets: ReturnType<typeof setOptions>
  value: string | null
  total: number
}

/**
 * The sets on the cards, each with how many characters show it. A picked set shows its icon and
 * name without the label, and a long name is cut short, to keep the select narrow.
 */
function SetFilter({ sets, value, total }: SetFilterProps) {
  const options = useMemo(
    () => [
      { value: "", label: t.allSets, hint: formatNumber(total) },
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
    [sets, total],
  )
  return (
    <LabeledSelect
      label={t.set}
      mark={value === null ? undefined : <span className="sr-only">{t.set}</span>}
      value={value ?? ""}
      options={options}
      onChange={picked => useCharacterListStore.getState().setSet(picked || null)}
      className={lang === "en" ? "w-72" : "w-36"}
    />
  )
}

const RARITIES = [5, 4] as const

/** Two chips beside the elements; pressing the chosen one again shows both. */
function RarityFilter() {
  const rarity = useCharacterListStore(s => s.rarity)
  const { setRarity } = useCharacterListStore.getState()
  return (
    <fieldset aria-label={t.byRarity} className="flex gap-1.5">
      {RARITIES.map(option => (
        <FilterChip
          key={option}
          pressed={rarity === option}
          onPress={() => setRarity(rarity === option ? null : option)}
        >
          {t.rarity(option)}
        </FilterChip>
      ))}
    </fieldset>
  )
}

function ByElement() {
  const element = useCharacterListStore(s => s.element)
  return (
    <ElementFilter
      value={element}
      onPick={useCharacterListStore.getState().setElement}
      all={t.all}
    />
  )
}
