// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { ChevronRight } from "lucide-react"
import { Fragment, useEffect, useMemo, useRef, useState } from "react"
import { CheckboxField } from "@/components/CheckboxField"
import { ElementFilter } from "@/components/ElementFilter"
import { ClearFilters, EmptyState } from "@/components/EmptyState"
import { Fold } from "@/components/Fold"
import { LinkButton } from "@/components/LinkButton"
import { SearchBox } from "@/components/SearchBox"
import { ShowOption, ShowSettings } from "@/components/ShowSettings"
import { type Group, lineUp, type Team } from "@/domain/gearTeam"
import { characterData } from "@/domain/names"
import { travelerGains } from "@/domain/travelerGains"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { useGearTeamStore } from "@/stores/gearTeamStore"
import { type TeamFilters, useGearViewStore } from "@/stores/gearViewStore"
import { EquipAllButton } from "./EquipButton"
import { PriorityView } from "./PriorityView"
import { TeamCard, WaitingCard } from "./TeamCard"
import { TeamDetails } from "./TeamDetails"
import { advisedChanges, GROUPS, teamGroups } from "./teamGroups"
import type { GearProps } from "./useSolo"
import { useWorking } from "./useWorking"

const t = text.gear.team
const GRID = "grid grid-cols-3 gap-x-2"

/**
 * Every character's best pieces, as the tab's options say to pick them: the last ones worked out,
 * while new ones are; none before the first.
 */
function useTeam({ account, gear, owner }: GearProps) {
  const fromOthers = useGearViewStore(s => s.fromOthers)
  const expected = useGearViewStore(s => s.expected)
  const team = useGearTeamStore(s => s.result)
  const working = useGearTeamStore(s => s.working)
  const error = useGearTeamStore(s => s.error)
  useEffect(() => {
    const source = { ...account, travelerGains: travelerGains(account) }
    const options = { fromOthers, expected }
    useGearTeamStore.getState().work(owner, { account: source, gear, options })
  }, [account, gear, owner, fromOthers, expected])
  useEffect(() => () => useGearTeamStore.getState().stop(), [])
  useWorking(working, error)
  const waiting = useMemo(
    () => (team ? undefined : lineUp(account, gear, { expected })),
    [team, account, gear, expected],
  )
  // After a failure the team is of what was asked before, as while the next is worked out.
  return { team, waiting, stale: working || error !== null }
}

/**
 * Every character with the pieces it gets when they pick in turn, by what is to be done about it;
 * in its place, while the order they pick in is set, the tiers.
 */
export function TeamView(props: GearProps) {
  const [ordering, setOrdering] = useState(false)
  const unowned = useGearViewStore(s => s.unowned)
  if (!ordering) return <Everyone {...props} onOrder={() => setOrdering(true)} />
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold text-[16px]">{t.order}</h2>
        <span className="text-[12px] text-muted">{t.orderNote}</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <CheckboxField
            checked={unowned}
            label={text.gear.priority.showUnowned}
            onChange={useGearViewStore.getState().setUnowned}
          />
          <Button onPress={() => setOrdering(false)}>{t.orderDone}</Button>
        </div>
      </div>
      <PriorityView account={props.account} gear={props.gear} />
    </>
  )
}

function matches(key: string, { query, element }: TeamFilters) {
  const { name, element: own } = characterData(key)
  const needle = query.trim().toLowerCase()
  return name.toLowerCase().includes(needle) && (element === null || own === element)
}

function Everyone({ onOrder, ...props }: GearProps & { onOrder: () => void }) {
  const filters = useGearViewStore(s => s.teamFilters)
  const { setTeamFilters, resetTeamFilters } = useGearViewStore.getState()
  const { team, waiting, stale } = useTeam(props)
  const members = team?.members ?? waiting?.members ?? []
  const bench = team?.bench ?? waiting?.bench ?? []
  const shown = members.filter(({ character }) => matches(character.key, filters))
  if (members.length === 0 && bench.length === 0) {
    return <EmptyState>{text.gear.noWearers}</EmptyState>
  }
  return (
    <>
      <p className="text-[12px] text-muted">{t.line}</p>
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox
          value={filters.query}
          label={text.gear.rail.search}
          onChange={query => setTeamFilters({ query })}
        />
        <ElementFilter value={filters.element} onPick={element => setTeamFilters({ element })} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Options />
          <Button variant="tertiary" onPress={onOrder}>
            {t.toPriority}
          </Button>
          {team && <EquipShown team={team} filters={filters} isDisabled={stale} />}
        </div>
      </div>
      {shown.length === 0 ? (
        <EmptyState action={members.length > 0 && <ClearFilters onPress={resetTeamFilters} />}>
          {members.length === 0 ? t.none : text.gear.rail.none}
        </EmptyState>
      ) : team ? (
        <Groups
          {...props}
          team={team}
          stale={stale}
          keys={new Set(shown.map(({ character }) => character.key))}
          filtered={filters.query.trim() !== "" || filters.element !== null}
        />
      ) : (
        <div className={GRID}>
          {shown.map(({ character }) => (
            <WaitingCard key={character.key} character={character} />
          ))}
        </div>
      )}
      {bench.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-[12px] text-muted">{t.bench(bench.length)}</p>
          <LinkButton label={t.toPriority} onPress={onOrder} />
        </div>
      )}
    </>
  )
}

type EquipProps = { team: Team; filters: TeamFilters; isDisabled: boolean }

/** Equips the characters shown that are better changed, in the order they pick. */
function EquipShown({ team, filters, isDisabled }: EquipProps) {
  const advised = useMemo(() => advisedChanges(team), [team])
  const wanted = advised.filter(({ characterKey }) => matches(characterKey, filters))
  return <EquipAllButton isDisabled={isDisabled} wanted={wanted} />
}

type GroupsProps = GearProps & {
  team: Team
  stale: boolean
  /** The characters the filters leave; `filtered` when they leave any out, which opens every group. */
  keys: ReadonlySet<string>
  filtered: boolean
}

const cardId = (key: string) => `gear-member-${key}-card`

function Groups({ team, stale, keys, filtered, ...props }: GroupsProps) {
  const [closed, setClosed] = useState<readonly Group[]>(["stay"])
  const [opened, setOpened] = useState<string | null>(null)
  const groups = useMemo(() => teamGroups(team), [team])
  const isIn = (group: Group) => groups[group].some(({ member }) => member.character.key === opened)
  const within = GROUPS.find(isIn)
  // Kept as it is, or no longer, the one opened moves to another group: the page follows it.
  const last = useRef({ opened, within })
  useEffect(() => {
    const before = last.current
    last.current = { opened, within }
    if (opened === null || opened !== before.opened || within === before.within) return
    document.getElementById(cardId(opened))?.focus()
  }, [opened, within])
  return GROUPS.map(group => {
    const own = groups[group].filter(({ member }) => keys.has(member.character.key))
    if (own.length === 0) return null
    const open = filtered || group === within || !closed.includes(group)
    const toggle = () => {
      setClosed(open ? [...closed, group] : closed.filter(other => other !== group))
      if (group === within) setOpened(null)
    }
    return (
      <section key={group} aria-label={t.groups[group]} className="flex flex-col gap-2">
        <button
          type="button"
          aria-expanded={open}
          disabled={filtered}
          onClick={toggle}
          className="flex cursor-pointer items-center gap-2 self-start rounded-[6px] text-left focus-visible:outline-2 focus-visible:outline-(--focus) focus-visible:outline-offset-2 disabled:cursor-default"
        >
          <ChevronRight
            aria-hidden
            className={cn("mg-fold-arrow size-3.5 flex-none text-muted", open && "rotate-90")}
          />
          <span className="font-semibold text-[14px]">{t.groups[group]}</span>
          <span className="tabular text-[13px] text-muted">{own.length}</span>
          <span className="text-[12px] text-muted">{t.groupHints[group]}</span>
        </button>
        {open && (
          // Dense, so that the cards after an opened one still fill its row.
          <div className={cn(GRID, "grid-flow-row-dense")}>
            {own.map(listed => {
              const { key } = listed.member.character
              const panel = `gear-member-${key}`
              return (
                <Fragment key={key}>
                  <TeamCard
                    listed={listed}
                    group={group}
                    gear={props.gear}
                    open={opened === key}
                    id={cardId(key)}
                    panel={panel}
                    onToggle={() => setOpened(opened === key ? null : key)}
                  />
                  <div className="col-span-full min-w-0">
                    <Fold open={opened === key} id={panel}>
                      <TeamDetails
                        {...props}
                        listed={listed}
                        group={group}
                        givenTo={team.givenTo}
                        stale={stale}
                      />
                    </Fold>
                  </div>
                </Fragment>
              )
            })}
          </div>
        )}
      </section>
    )
  })
}

/** "Options": the choices few players change, out of the way. */
function Options() {
  const fromOthers = useGearViewStore(s => s.fromOthers)
  const expected = useGearViewStore(s => s.expected)
  const { setFromOthers, setExpected } = useGearViewStore.getState()
  return (
    <ShowSettings label={t.options} title={t.optionsLabel}>
      <ShowOption
        name={t.fromOthers}
        hint={t.fromOthersHint}
        on={fromOthers}
        onChange={setFromOthers}
      />
      <ShowOption name={t.expected} hint={t.expectedHint} on={expected} onChange={setExpected} />
    </ShowSettings>
  )
}
