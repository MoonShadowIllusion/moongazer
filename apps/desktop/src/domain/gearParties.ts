// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** The parties to gear: those the player saved, and those set up in the game. */

import type { Account } from "./account"
import { wielderKey } from "./builds"
import { ANY, buildsOf, CURRENT, type GearData, PARTY_SIZE, type Party } from "./gear"
import { gearable, type Source } from "./gearTeam"
import { pickOrder } from "./gearTiers"

/** A party as the page has it: its members are characters of the account that can be geared. */
export type ShownParty = Party & {
  main: string
  /** Without the builds that are gone: those members are geared as elsewhere. */
  builds: Record<string, string>
  /** The slot of one of the game's; none for a saved one. */
  slot?: number
  /** Whether it is the one in use in the game. */
  current: boolean
}

/** Fewer than these are no party of the game's to list. */
const LEAST_MEMBERS = 2

/** Whether a character can be geared by a build's id, CURRENT or ANY. */
const isThere = (gear: GearData, key: string, by: string) =>
  by === CURRENT || by === ANY || buildsOf(gear, key).some(({ id }) => id === by)

/**
 * The saved parties and those of the game's with other members. Any Traveler is the one that
 * stands for them all in gearing. A party keeps only the members the account has.
 */
export function partiesOf(
  account: Source & Pick<Account, "parties" | "currentParty">,
  gear: GearData,
): { saved: ShownParty[]; game: ShownParty[] } {
  const keyOf = new Map(gearable(account, gear).map(each => [each.wielder, each.character.key]))
  const order = pickOrder(gear.tiers)
  const show = (party: Party): Omit<ShownParty, "current">[] => {
    const found = party.members.flatMap(key => {
      const shown = keyOf.get(wielderKey(key))
      return shown === undefined ? [] : [{ key, shown }]
    })
    const members = found.map(({ shown }) => shown)
    const [first] = members
    if (first === undefined) return []
    const main =
      found.find(({ key }) => key === party.main)?.shown ??
      order.find(key => members.includes(key)) ??
      first
    const builds = Object.fromEntries(
      found.flatMap(({ key, shown }) => {
        const by = Object.hasOwn(party.builds, key) ? party.builds[key] : undefined
        return by !== undefined && isThere(gear, shown, by) ? [[shown, by]] : []
      }),
    )
    return [{ ...party, members, main, builds }]
  }

  const game = (account.parties ?? []).flatMap(({ slot, name, characters }) =>
    show({ id: `game:${slot}`, name, members: unique(characters), builds: {} })
      .filter(({ members }) => members.length >= LEAST_MEMBERS)
      .map(party => ({ ...party, slot, current: slot === account.currentParty })),
  )
  const inUse = game.find(({ current }) => current)
  const saved = gear.parties.flatMap(show).map(party => ({
    ...party,
    current: inUse !== undefined && isSameParty(party, inUse),
  }))
  return {
    saved,
    game: game.filter(party => !saved.some(other => isSameParty(party, other))),
  }
}

const unique = (keys: readonly string[]) => [...new Set(keys)].slice(0, PARTY_SIZE)

const isSameParty = (a: Pick<Party, "members">, b: Pick<Party, "members">) =>
  a.members.length === b.members.length && a.members.every(key => b.members.includes(key))

/** The builds with each member of the party geared the way it is there. */
export function gearInParty(gear: GearData, { builds }: Pick<ShownParty, "builds">): GearData {
  const picked = { ...gear.picked }
  for (const [key, by] of Object.entries(builds)) {
    // The first build is what a character with none picked is geared by.
    if (by === buildsOf(gear, key)[0]?.id) delete picked[key]
    else picked[key] = by
  }
  return { ...gear, picked }
}
