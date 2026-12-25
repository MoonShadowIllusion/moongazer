// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** The pieces that everyone's tab and the saved parties suggest. Only the gear worker imports it. */

import type { GearData } from "./gear"
import { gearInParty, type ShownParty } from "./gearParties"
import { partyGear } from "./gearParty"
import { placesOf, type Source, suggestedFive, type Team, type TeamOptions } from "./gearTeam"
import { teamGear } from "./gearTeamSearch"

/** By the place of each piece, the keys of the characters it is suggested for. */
export function usedOf(
  account: Source,
  gear: GearData,
  options: TeamOptions,
  parties: readonly Pick<ShownParty, "members" | "main" | "builds">[],
): [number, string[]][] {
  const { place } = placesOf(account.artifacts)
  const used = new Map<number, Set<string>>()
  const add = ({ members }: Team) => {
    for (const member of members) {
      for (const artifact of suggestedFive(member)) {
        const at = place(artifact)
        used.set(at, (used.get(at) ?? new Set()).add(member.character.key))
      }
    }
  }
  add(teamGear(account, gear, options))
  for (const party of parties) {
    const found = partyGear(account, gearInParty(gear, party), party, options)
    if (found) add(found.team)
  }
  return [...used].map(([at, keys]) => [at, [...keys]])
}
