// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { wielderKey } from "@/domain/builds"
import { type GearData, PARTY_SIZE, type Party } from "@/domain/gear"
import type { ShownParty } from "@/domain/gearParties"
import { characterData } from "@/domain/names"
import { text } from "@/i18n"
import { useGearStore } from "@/stores/gearStore"
import { useGearViewStore } from "@/stores/gearViewStore"
import { pickedBy } from "./picking"

const t = text.gear.party

/** A member's loss is told from this much, in percent, on. */
export const TOLD = 0.5

/** A party before it has its first member. */
export const DRAFT: ShownParty = {
  id: "new",
  name: "",
  members: [],
  main: "",
  builds: {},
  current: false,
}

/** A party's name: the player's, else its place in the game, else who leads it. */
export function partyName({ name, slot, main, members }: ShownParty) {
  if (name) return name
  if (slot !== undefined) return t.slotName(slot)
  return members.length > 0 ? t.nameOf(characterData(main).name) : t.create
}

/**
 * Changes a party; one that is not the player's yet, of the game's or new, is saved as one. One of
 * the game's keeps the name it is shown by. Saved members the snapshot shown does not have stay,
 * as long as there is room: parties are the account's, not the snapshot's.
 */
export function changeParty(shown: ShownParty, change: Partial<Omit<Party, "id">>) {
  const shownName = shown.slot === undefined ? shown.name : partyName(shown)
  const { name, members, builds } = { ...shown, name: shownName, ...change }
  if (members.length === 0) return
  const { data, change: save } = useGearStore.getState()
  const before = data.parties.find(({ id }) => id === shown.id)
  const isSaved = before !== undefined
  // Only one the player chose is kept: the party's best changes with its members.
  const chosen = change.main ?? (before?.main === undefined ? undefined : shown.main)
  const listed = new Set(shown.members.map(wielderKey))
  const unseen = (before?.members ?? []).filter(key => !listed.has(wielderKey(key)))
  const all = [...members, ...unseen].slice(0, PARTY_SIZE)
  const main = !change.main && unseen.includes(before?.main ?? "") ? before?.main : chosen
  const theirs = Object.entries(before?.builds ?? {}).filter(([key]) => unseen.includes(key))
  const party: Party = {
    id: isSaved ? shown.id : crypto.randomUUID(),
    name,
    members: all,
    ...(main !== undefined && all.includes(main) && { main }),
    builds: Object.fromEntries(
      [...theirs, ...Object.entries(builds)].filter(([key]) => all.includes(key)),
    ),
  }
  save(({ parties, ...rest }) => ({
    ...rest,
    parties: isSaved
      ? parties.map(each => (each.id === party.id ? party : each))
      : [...parties, party],
  }))
  // Nothing is saved for a snapshot without a UID.
  const { parties } = useGearStore.getState().data
  if (parties.includes(party)) useGearViewStore.getState().setParty(party.id)
}

/** Gears a member by a build's id, CURRENT or ANY in this party only. */
export function pickInParty(gear: GearData, party: ShownParty, key: string, by: string) {
  const { [key]: _, ...rest } = party.builds
  // What it is geared by elsewhere needs no choice kept.
  changeParty(party, { builds: by === pickedBy(gear, key) ? rest : { ...rest, [key]: by } })
}

/** Deletes a saved party. */
export function deleteParty({ id }: ShownParty) {
  useGearStore
    .getState()
    .change(data => ({ ...data, parties: data.parties.filter(each => each.id !== id) }))
  useGearViewStore.getState().setParty(null)
}
