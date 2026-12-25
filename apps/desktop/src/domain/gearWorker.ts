// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** The gear worker: works out the gear page's suggestions off the page's thread. */

import { type GearData, type Presets, setPresets } from "./gear"
import type { ShownParty } from "./gearParties"
import { type PackedParty, type PartyOptions, partyGear } from "./gearParty"
import { seedsOf } from "./gearSeedSearch"
import { type PackedSeeds, packSeeds } from "./gearSeeds"
import { type PackedSolo, packSolo, type SoloMark, type SoloOptions } from "./gearSolo"
import { soloGear, soloMarks } from "./gearSoloSearch"
import { type PackedTeam, packTeam, type Source, type TeamOptions } from "./gearTeam"
import { type BuildGoals, buildGoals, teamGear } from "./gearTeamSearch"
import { type Reach, reachOf } from "./gearTidy"
import { usedOf } from "./gearUsed"

export type GearJobs = {
  team: { ask: { account: Source; gear: GearData; options: TeamOptions }; answer: PackedTeam }
  party: {
    ask: {
      account: Source
      gear: GearData
      party: Pick<ShownParty, "members" | "main">
      options: PartyOptions
    }
    /** None where fewer than two members can be geared. */
    answer: PackedParty | null
  }
  goals: {
    ask: { account: Source; gear: GearData; character: string; options: TeamOptions }
    answer: BuildGoals
  }
  solo: {
    /** `tries` are pieces by their place among the account's artifacts. */
    ask: {
      account: Source
      gear: GearData
      character: string
      options: SoloOptions
      tries: number[]
    }
    /** None for a character without a score. */
    answer: PackedSolo | null
  }
  marks: {
    ask: { account: Source; gear: GearData; characters: string[]; options: SoloOptions }
    answer: Record<string, SoloMark>
  }
  seeds: {
    ask: { account: Source; gear: GearData; character: string }
    /** None for a character without a score. */
    answer: PackedSeeds | null
  }
  used: {
    ask: {
      account: Source
      gear: GearData
      options: TeamOptions
      teams: Pick<ShownParty, "members" | "main" | "builds">[]
    }
    answer: [number, string[]][]
  }
  reach: {
    ask: { account: Source; gear: GearData; characters: string[]; grade: string }
    answer: [number, Reach][]
  }
}
export type GearAsk = { [K in keyof GearJobs]: { job: K } & GearJobs[K]["ask"] }[keyof GearJobs]
/** With the default builds the page goes by. */
export type GearQuestion = GearAsk & { presets: Presets }
export type GearAnswer = { answer: GearJobs[keyof GearJobs]["answer"] } | { error: string }

function answerTo(ask: GearAsk): GearJobs[keyof GearJobs]["answer"] {
  const { account, gear } = ask
  switch (ask.job) {
    case "team":
      return packTeam(teamGear(account, gear, ask.options), account.artifacts)
    case "party": {
      const party = partyGear(account, gear, ask.party, ask.options)
      return party ? { ...party, team: packTeam(party.team, account.artifacts) } : null
    }
    case "goals":
      return buildGoals(account, gear, ask.character, ask.options)
    case "solo": {
      const tries = ask.tries.flatMap(place => account.artifacts[place] ?? [])
      const solo = soloGear(account, gear, ask.character, ask.options, tries)
      return solo ? packSolo(solo, account.artifacts) : null
    }
    case "marks":
      return soloMarks(account, gear, ask.characters, ask.options)
    case "seeds": {
      const seeds = seedsOf(account, gear, ask.character)
      return seeds ? packSeeds(seeds, account.artifacts) : null
    }
    case "used":
      return usedOf(account, gear, ask.options, ask.teams)
    case "reach":
      return reachOf(account, gear.weights, ask.characters, ask.grade)
  }
}

self.onmessage = ({ data }: MessageEvent<GearQuestion>) => {
  const reply = (message: GearAnswer) => self.postMessage(message)
  try {
    setPresets(data.presets)
    reply({ answer: answerTo(data) })
  } catch (error) {
    reply({ error: error instanceof Error ? error.message : String(error) })
  }
}
