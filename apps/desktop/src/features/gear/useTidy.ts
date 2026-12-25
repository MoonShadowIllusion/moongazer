// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useEffect, useMemo, useState } from "react"
import { EMPTY_GEAR } from "@/domain/gear"
import { markOf, withoutDropped } from "@/domain/gearMarks"
import { partiesOf } from "@/domain/gearParties"
import {
  type Hope,
  hopesOf,
  idsOf,
  lockChange,
  type PieceId,
  type Reach,
  type Verdict,
  verdictOf,
} from "@/domain/gearTidy"
import type { Artifact } from "@/domain/good"
import { travelerGains } from "@/domain/travelerGains"
import { useGearSeedStore } from "@/stores/gearSeedStore"
import { useGearReachStore, useGearUsedStore } from "@/stores/gearTidyStore"
import { useGearViewStore } from "@/stores/gearViewStore"
import { useGearKeys } from "./CharacterTab"
import { useSeeds } from "./useSeeds"
import type { GearProps } from "./useSolo"
import { countedWearers, type RankedRow, rankRows, type ValueTable } from "./values"

/** A piece with whether it is kept and why, and what to change about its lock. */
export type TidyRow = Verdict & {
  id: PieceId
  ranked: RankedRow
  artifact: Artifact
  mark: ReturnType<typeof markOf>
  change: ReturnType<typeof lockChange>
}

/** What takes working out, by piece: whom it is suggested for or worth levelling for, and its chance. */
type Found = {
  used: ReadonlyMap<PieceId, readonly string[]>
  hopes: ReadonlyMap<PieceId, Hope>
  reach: ReadonlyMap<PieceId, Reach>
}

/**
 * Every 5-star piece judged; none until all it goes by is worked out for the first time. After
 * that the last answers stand, on the pieces as they are now, until the next are complete.
 */
export function useTidy(props: GearProps, table: ValueTable) {
  const { account, gear } = props
  const grade = useGearViewStore(s => s.keepGrade)
  const chance = useGearViewStore(s => s.keepChance)
  const valuedFor = useGearViewStore(s => s.valuedFor)
  const keys = useGearKeys(account, gear)
  const counted = useMemo(
    () =>
      countedWearers(table, valuedFor).flatMap(index => table.wearers[index]?.character.key ?? []),
    [table, valuedFor],
  )
  const { found, isComplete, done, error } = useFound(props, keys, counted)
  const [last, setLast] = useState(found)
  if (found && found !== last) setLast(found)
  const facts = found ?? last
  const { marks } = gear
  const rows = useMemo(() => {
    if (!facts) return null
    const idOf = idsOf(account.artifacts)
    return rankRows(table, valuedFor).flatMap((ranked): TidyRow[] => {
      const { artifact } = ranked.row
      if (artifact.rarity !== 5) return []
      const id = idOf(artifact) ?? ""
      const mark = markOf(marks, artifact)
      const verdict = verdictOf(
        {
          artifact,
          mark,
          used: facts.used.get(id),
          hope: facts.hopes.get(id),
          reach: facts.reach.get(id),
          value: ranked.value,
          by: ranked.best?.wearer.character.key,
        },
        { grade, chance },
      )
      const judged = { ...verdict, ranked, artifact, mark }
      return [{ ...judged, id, change: lockChange(judged) }]
    })
  }, [facts, account, table, valuedFor, marks, grade, chance])
  return { rows, isComplete, done, total: keys.length, error }
}

/** Has everything worked out, and puts it together by piece once all of it is there. */
function useFound(props: GearProps, keys: readonly string[], counted: readonly string[]) {
  const { account, gear, owner } = props
  const grade = useGearViewStore(s => s.keepGrade)
  const chance = useGearViewStore(s => s.keepChance)
  const fromOthers = useGearViewStore(s => s.fromOthers)
  const expected = useGearViewStore(s => s.expected)
  const seeds = useGearSeedStore(s => s.found)
  const ready = useGearSeedStore(s => s.ready)
  const seedError = useGearSeedStore(s => s.error)
  const seedOwner = useGearSeedStore(s => s.owner)
  const used = useGearUsedStore()
  const reach = useGearReachStore()
  // Locks and stars change none of the answers, so changing one asks nothing again.
  const source = useMemo(
    () => ({
      ...account,
      artifacts: account.artifacts.map(each => ({ ...each, lock: false, astralMark: false })),
      travelerGains: travelerGains(account),
    }),
    [account],
  )
  useSeeds(props, keys)
  useEffect(() => {
    const teams = partiesOf(account, gear).saved.map(({ members, main, builds }) => ({
      members,
      main,
      builds,
    }))
    const options = { fromOthers, expected }
    useGearUsedStore.getState().work(owner, { account: source, gear, options, teams })
  }, [account, source, gear, owner, fromOthers, expected])
  const { weights } = gear
  useEffect(() => {
    const question = { gear: { ...EMPTY_GEAR, weights }, characters: [...counted], grade }
    useGearReachStore.getState().work(owner, { account: source, ...question })
  }, [source, weights, owner, counted, grade])
  useEffect(
    () => () => {
      useGearUsedStore.getState().stop()
      useGearReachStore.getState().stop()
    },
    [],
  )
  const done = keys.filter(key => ready.has(key)).length
  // Before the first question for this account, the stores still have the last one's answers.
  const isOwn = [seedOwner, used.owner, reach.owner].every(each => each === owner)
  const isComplete = isOwn && done === keys.length && !used.working && !reach.working
  const error = seedError ?? used.error ?? reach.error
  const { marks } = gear
  const found = useMemo((): Found | null => {
    if (!isComplete || error !== null || !used.result || !reach.result) return null
    const idOf = idsOf(account.artifacts)
    const all = keys.flatMap(character => {
      const own = seeds.get(character)
      return own ? [{ character, ...withoutDropped(own, marks) }] : []
    })
    const suggested = new Map([...used.result].map(([id, by]) => [id, new Set(by)]))
    for (const { character, five } of all) {
      for (const artifact of five) {
        const id = idOf(artifact)
        if (id !== undefined) suggested.set(id, (suggested.get(id) ?? new Set()).add(character))
      }
    }
    const hopes = hopesOf(
      all.filter(({ character }) => counted.includes(character)),
      chance,
    )
    return {
      used: new Map([...suggested].map(([id, by]) => [id, keys.filter(key => by.has(key))])),
      hopes: new Map([...hopes].map(([artifact, hope]) => [idOf(artifact) ?? "", hope])),
      reach: reach.result,
    }
  }, [isComplete, error, used.result, reach.result, account, keys, seeds, marks, counted, chance])
  return { found, isComplete: found !== null, done, error }
}
