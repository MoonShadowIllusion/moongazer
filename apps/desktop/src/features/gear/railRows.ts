// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import type { Element, WeaponType } from "@/domain/elements"
import type { RailFilters } from "@/stores/gearViewStore"

/** What the list of characters filters one by. */
export type RailPerson = {
  key: string
  name: string
  element?: Element
  weapon?: WeaponType
  rarity?: number
}
/** What a tab says of a character: one of its statuses, and by how much, for the order. */
export type RailStatus = { status: string; by: number }

/**
 * The characters the filters leave, and of those the ones with the status chosen, the furthest
 * first. While the statuses are not known yet, the one chosen leaves everyone.
 */
export function railRows<P extends RailPerson>(
  people: readonly P[],
  { query, element, weaponType, rarity }: RailFilters,
  status: string | null,
  statuses: ReadonlyMap<string, RailStatus> | undefined,
) {
  const needle = query.trim().toLowerCase()
  const matching = people.filter(
    person =>
      person.name.toLowerCase().includes(needle) &&
      (element === null || person.element === element) &&
      (weaponType === null || person.weapon === weaponType) &&
      (rarity === null || person.rarity === rarity),
  )
  const by = (person: P) => statuses?.get(person.key)?.by ?? 0
  const shown =
    status === null || !statuses
      ? matching
      : matching
          .filter(({ key }) => statuses.get(key)?.status === status)
          .sort((a, b) => by(b) - by(a))
  return { matching, shown }
}
