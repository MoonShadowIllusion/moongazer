// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** Asking the gear worker, which has the search and miao-plugin's entries: the page loads neither. */

import { askWorker, lastingWorker } from "@/lib/worker"
import { currentPresets } from "./gear"
import type { GearAsk, GearJobs, GearQuestion } from "./gearWorker"

const make = () => new Worker(new URL("./gearWorker.ts", import.meta.url), { type: "module" })

const withPresets = (ask: GearAsk): GearQuestion => ({ ...ask, presets: currentPresets() })

export const askTeam = (ask: GearJobs["team"]["ask"]) =>
  askWorker<GearJobs["team"]["answer"]>(make, withPresets({ job: "team", ...ask }))

export const askParty = (ask: GearJobs["party"]["ask"]) =>
  askWorker<GearJobs["party"]["answer"]>(make, withPresets({ job: "party", ...ask }))

/** Kept while a character is looked at: every piece tried asks again. */
const soloWorker = lastingWorker(make)
export const askSolo = (ask: GearJobs["solo"]["ask"]) =>
  soloWorker.ask<GearJobs["solo"]["answer"]>(withPresets({ job: "solo", ...ask }))
export const endSolo = soloWorker.end

export const askMarks = (ask: GearJobs["marks"]["ask"]) =>
  askWorker<GearJobs["marks"]["answer"]>(make, withPresets({ job: "marks", ...ask }))

/** Kept while every character is asked about in turn. */
const seedWorker = lastingWorker(make)
export const askSeeds = (ask: GearJobs["seeds"]["ask"]) =>
  seedWorker.ask<GearJobs["seeds"]["answer"]>(withPresets({ job: "seeds", ...ask }))
export const endSeeds = seedWorker.end

export const askUsed = (ask: GearJobs["used"]["ask"]) =>
  askWorker<GearJobs["used"]["answer"]>(make, withPresets({ job: "used", ...ask }))

export const askReach = (ask: GearJobs["reach"]["ask"]) =>
  askWorker<GearJobs["reach"]["answer"]>(make, withPresets({ job: "reach", ...ask }))

export const askGoals = (ask: GearJobs["goals"]["ask"]) =>
  askWorker<GearJobs["goals"]["answer"]>(make, withPresets({ job: "goals", ...ask }))
