// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import {
  changeBy,
  type Group,
  groupOf,
  losesPieces,
  lowers,
  type MemberGear,
  type Team,
} from "@/domain/gearTeam"
import type { Artifact } from "@/domain/good"

/** The groups of the list, from the top. */
export const GROUPS = ["change", "choose", "stay"] as const satisfies readonly Group[]

export type Listed = {
  member: MemberGear
  /** How much more its pieces do, or its own sets where that is suggested, as changeBy has it. */
  by?: number
  /** Whether the number drops: as the player's build has it, or as its pieces go to others. */
  lower: boolean
  /** Whether that is for the pieces that go to others. */
  ceded: boolean
}

/** What is to be done about a character, and what that comes to. */
export function listedOf(member: MemberGear, { givenTo }: Pick<Team, "givenTo">) {
  const loses = !member.kept && losesPieces(member, givenTo)
  const lower = lowers(member)
  const { now, next } = member.keeping ?? member
  const group: Group = member.kept ? "stay" : groupOf(member, loses)
  const listed: Listed = { member, by: next && changeBy(now, next), lower, ceded: loses && lower }
  return { group, listed }
}

/** The characters better changed with the pieces to put on them, in the order they pick. */
export function advisedChanges(team: Team): { characterKey: string; picks: Artifact[] }[] {
  return team.members.flatMap(member => {
    const { worn, picks = [] } = member
    // One that only loses a piece has none to put on.
    const isFresh = picks.some(pick => !worn.some(({ artifact }) => artifact === pick.artifact))
    if (!isFresh || listedOf(member, team).group !== "change") return []
    return [{ characterKey: member.character.key, picks: picks.map(({ artifact }) => artifact) }]
  })
}

/**
 * The characters by what is to be done about them: those to change and those to choose about by
 * how much more they do, the ones that do less last; the rest in the order they pick.
 */
export function teamGroups(team: Team): Record<Group, Listed[]> {
  const groups: Record<Group, Listed[]> = { change: [], choose: [], stay: [] }
  for (const member of team.members) {
    const { group, listed } = listedOf(member, team)
    groups[group].push(listed)
  }
  // What did nothing before is furthest ahead with anything; what nothing fits comes last.
  const rank = ({ member, by = Number.MAX_VALUE }: Listed) =>
    member.closest ? -Number.MAX_VALUE : by
  for (const id of ["change", "choose"] as const) groups[id].sort((a, b) => rank(b) - rank(a))
  return groups
}
