// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useMemo } from "react"
import { useShallow } from "zustand/react/shallow"
import { Bar } from "@/components/Bar"
import { ColumnHeader } from "@/components/ColumnHeader"
import { ClearFilters, EmptyLine, EmptyState } from "@/components/EmptyState"
import { GameIcon } from "@/components/GameIcon"
import { Panel } from "@/components/Panel"
import { iconTone, RarityChip } from "@/components/RarityChip"
import { SearchBox } from "@/components/SearchBox"
import { ShownCount } from "@/components/ShownCount"
import { ShowOption, ShowSettings } from "@/components/ShowSettings"
import { StatTile } from "@/components/StatTile"
import { Tip } from "@/components/Tip"
import {
  type CookingView,
  cookingView,
  listedRecipes,
  RECIPE_TYPES,
  type RecipeInfo,
  type RecipeRow,
  type RecipeStatus,
  SPECIAL_DISHES,
  type SpecialFilter,
  specialStatus,
} from "@/domain/cooking"
import { lookup } from "@/domain/names"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { type SortValues, sortRows } from "@/lib/sortRows"
import { useCurrentAccount } from "@/stores/accountStore"
import { type RecipeSortKey, useCookingListStore } from "@/stores/cookingListStore"
import { AccountNotices, PageHead } from "./parts"

const t = text.cookingPage
const STATUSES: RecipeStatus[] = ["unlearned", "learning", "mastered"]
const SORT_VALUES: SortValues<RecipeRow, RecipeSortKey> = {
  name: r => r.info.name,
  type: r => RECIPE_TYPES.indexOf(r.info.type),
  level: r => (r.level === undefined ? undefined : r.level / r.info.most),
  status: r => STATUSES.indexOf(r.status),
}
const RARITIES = [5, 4, 3, 2, 1]
const SPECIALS: SpecialFilter[] = ["any", "had", "notHad", "notOwned"]

function useFilters() {
  return useCookingListStore(
    useShallow(({ type, status, rarity, special }) => ({ type, status, rarity, special })),
  )
}

/** The filtered recipes, as the search and the column filters leave them. */
function useListed(view: CookingView) {
  const filters = useFilters()
  const query = useCookingListStore(s => s.query)
  return listedRecipes(view, filters, query)
}

/** The recipes: which are learned, how far each is cooked and whose special dishes are had. */
export function CookingPage() {
  const { account } = useCurrentAccount()
  const shown = useCookingListStore(s => s.shown)
  const view = useMemo(() => (account ? cookingView(account, shown) : undefined), [account, shown])
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHead back title={t.title}>
        {view && <Stats view={view} />}
      </PageHead>
      <AccountNotices />
      {account && !view && <EmptyState>{t.notRead}</EmptyState>}
      {view && <Toolbar view={view} />}
      {view && <Table view={view} />}
    </div>
  )
}

const share = (part: number, of: number) => (of > 0 ? part / of : 0)

function Stats({ view }: { view: CookingView }) {
  const total = view.rows.length
  return (
    <>
      <StatTile
        label={t.learned}
        value={view.learned}
        of={total}
        bar={share(view.learned, total)}
      />
      <StatTile
        label={t.mastered}
        value={view.mastered}
        of={view.learned}
        bar={share(view.mastered, view.learned)}
        tip={t.masteredLine}
      />
      {view.specialsHad === undefined ? (
        <StatTile label={t.specials} value={t.specialsNotRead} />
      ) : (
        <StatTile
          label={t.specials}
          value={view.specialsHad}
          of={SPECIAL_DISHES}
          bar={share(view.specialsHad, SPECIAL_DISHES)}
          tip={t.specialsLine}
        />
      )}
    </>
  )
}

function Toolbar({ view }: { view: CookingView }) {
  const query = useCookingListStore(s => s.query)
  const { setQuery } = useCookingListStore.getState()
  const shown = useListed(view).length
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <SearchBox value={query} label={t.search} onChange={setQuery} />
      <ShownMenu hidden={view.hidden} />
      <ShownCount shown={shown} total={view.rows.length} format={t.shown} />
    </div>
  )
}

const STATUS_TONES: Record<RecipeStatus, string> = {
  mastered: "text-(--ok)",
  learning: "",
  unlearned: "text-muted",
}

function Table({ view }: { view: CookingView }) {
  const sort = useCookingListStore(s => s.sort)
  const { type, status, rarity, special } = useFilters()
  const { setSort, setFilters } = useCookingListStore.getState()
  const rows = sortRows(useListed(view), sort, SORT_VALUES)
  const sortBy = (key: RecipeSortKey, firstDesc = false) => ({
    key,
    sort,
    onSort: setSort,
    firstDesc,
  })
  return (
    <Panel className="p-2">
      <table className="w-full text-[13px]">
        <thead>
          <tr>
            <ColumnHeader
              label={t.columns.recipe}
              sortBy={sortBy("name")}
              filterBy={{
                picks: rarity,
                all: t.allRarities,
                options: RARITIES.map(value => ({ value, label: text.characters.rarity(value) })),
                onPick: rarity => setFilters({ rarity }),
              }}
            />
            <ColumnHeader
              label={t.columns.type}
              sortBy={sortBy("type")}
              filterBy={{
                picks: type,
                all: t.allTypes,
                options: RECIPE_TYPES.map(value => ({ value, label: t.types[value] })),
                onPick: type => setFilters({ type }),
              }}
            />
            <ColumnHeader label={t.columns.proficiency} sortBy={sortBy("level", true)} />
            <ColumnHeader
              label={t.columns.special}
              filterBy={{
                picks: special,
                all: t.specialFilters.all,
                options: SPECIALS.map(value => ({ value, label: t.specialFilters[value] })),
                onPick: special => setFilters({ special }),
              }}
            />
            <ColumnHeader label={t.columns.source} />
            <ColumnHeader
              label={t.columns.status}
              end
              sortBy={sortBy("status")}
              filterBy={{
                picks: status,
                all: t.filters.all,
                options: STATUSES.map(value => ({ value, label: t.filters[value] })),
                onPick: status => setFilters({ status }),
              }}
            />
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr
              key={row.info.id}
              className={cn("border-border border-t", row.status === "mastered" && "text-muted")}
            >
              <td className="px-3 py-1.5">
                <Name info={row.info} />
              </td>
              <td className="whitespace-nowrap px-3 py-1.5">{t.types[row.info.type]}</td>
              <td className="px-3 py-1.5">
                <Proficiency row={row} />
              </td>
              <td className="px-3 py-1.5">
                <Special row={row} />
              </td>
              {/* Takes the width left; a longer text is cut, whole in its tip. */}
              <td className="w-full max-w-0 px-3 py-1.5 text-muted">
                <Tip content={sourceText(row.info)} className="block truncate">
                  {sourceText(row.info)}
                </Tip>
              </td>
              <td
                className={cn("whitespace-nowrap px-3 py-1.5 text-right", STATUS_TONES[row.status])}
              >
                {t.status[row.status]}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && (
        <EmptyLine
          action={<ClearFilters onPress={useCookingListStore.getState().reset} />}
          className="border-border border-t px-3"
        >
          {t.noMatch}
        </EmptyLine>
      )}
    </Panel>
  )
}

/** The dish's icon, name and stars; its tip gives the effect and the ingredients. */
function Name({ info }: { info: RecipeInfo }) {
  return (
    <Tip
      content={<RecipeTip info={info} />}
      bubbleClassName="flex w-[320px] flex-col gap-2"
      className="flex min-w-[180px] items-center gap-2"
    >
      <GameIcon
        icon={info.icon}
        label={info.name}
        className={cn("size-8 rounded-[6px] text-[13px]", iconTone(info.rarity))}
      />
      {/* In the text, so that they stay after a name of two lines. */}
      <span className="font-normal">
        {info.name}
        <RarityChip rarity={info.rarity} className="ml-2" />
      </span>
    </Tip>
  )
}

function RecipeTip({ info }: { info: RecipeInfo }) {
  return (
    <>
      <span className="font-semibold">{info.name}</span>
      {info.effect && <span className="whitespace-pre-line">{info.effect}</span>}
      <span className="text-[12px] text-muted">{t.ingredients}</span>
      <span className="flex flex-wrap gap-x-3 gap-y-1.5">
        {info.ingredients.map(({ key, count }) => {
          const { name, icon } = lookup("materials", key)
          return (
            <span key={key} className="flex items-center gap-1.5 tabular">
              <GameIcon icon={icon} label={name} className="size-6 rounded-[6px] text-[11px]" />
              {t.ingredient(name, count)}
            </span>
          )
        })}
      </span>
      <span className="text-[12px] text-muted">{t.autoCook(info.most)}</span>
    </>
  )
}

function Proficiency({ row }: { row: RecipeRow }) {
  if (row.level === undefined) return <span className="text-muted">{text.number.missing}</span>
  return (
    <span className="flex min-w-[96px] items-center gap-2 tabular">
      <Bar value={row.level / row.info.most} className="h-1.5 w-12 flex-none" />
      {t.level(row.level, row.info.most)}
    </span>
  )
}

/**
 * The character who makes the dish's special dish, then that dish, in their own column: the
 * character faded until the account has them, the dish until the archive has it; its tip says
 * whether the archive has the dish.
 */
function Special({ row }: { row: RecipeRow }) {
  const special = row.info.special
  if (!special) return <span className="text-muted">{text.number.missing}</span>
  const dish = lookup("materials", special.dish)
  const character = lookup("characters", special.character)
  const status = specialStatus(row) ?? "notRead"
  const tone = status === "had" ? "text-(--ok)" : "text-muted"
  return (
    <Tip
      content={
        <>
          <span className="font-semibold">{dish.name}</span>
          <span>{t.specialHow(character.name)}</span>
          <span className={tone}>{t.specialStatus[status]}</span>
        </>
      }
      bubbleClassName="flex flex-col gap-1"
      className="flex min-w-[170px] items-center gap-2"
    >
      <GameIcon
        icon={character.icon}
        label={character.name}
        className={cn(
          "size-6 flex-none rounded-full bg-surface-secondary text-[11px]",
          row.specialOwned === false && "opacity-40",
        )}
      />
      <GameIcon
        icon={dish.icon}
        label={dish.name}
        className={cn(
          "size-7 flex-none rounded-[6px] text-[12px]",
          iconTone(row.info.rarity),
          !row.specialHad && "opacity-40",
        )}
      />
      <span className={cn(row.specialHad ? "text-(--ok)" : "text-muted")}>{dish.name}</span>
    </Tip>
  )
}

/** Whether recipes the account can no longer learn are listed and counted. */
function ShownMenu({ hidden }: { hidden: number }) {
  const shown = useCookingListStore(s => s.shown)
  const { setShown } = useCookingListStore.getState()
  const rows: { key: keyof typeof shown; name: string; hint: string }[] = [
    { key: "ended", name: t.shownEnded, hint: t.shownEndedHint },
    { key: "otherServer", name: t.shownOtherServer, hint: t.shownOtherServerHint },
  ]
  return (
    <ShowSettings
      label={hidden > 0 ? t.shownHidden(hidden) : undefined}
      title={t.shownMenu}
      note={t.shownLine}
    >
      {rows.map(row => (
        <ShowOption
          key={row.key}
          name={row.name}
          hint={row.hint}
          on={shown[row.key]}
          onChange={on => setShown({ ...shown, [row.key]: on })}
        />
      ))}
    </ShowSettings>
  )
}

function sourceText(info: RecipeInfo): string {
  const parts = [
    ...(info.starter ? [t.source.starter] : []),
    ...info.sources.map(s => {
      if (s.kind === "reputation") return t.source.reputation(s.city, s.level)
      if (s.kind === "quest") return t.source.quest(t.questTypes[s.type], s.quest)
      return s.text
    }),
  ]
  return parts.length > 0 ? parts.join(t.source.separator) : text.number.missing
}
