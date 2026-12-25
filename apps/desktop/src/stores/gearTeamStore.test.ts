// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { beforeEach, describe, expect, it, vi } from "vitest"
import { BUNDLED_PRESETS, EMPTY_GEAR } from "@/domain/gear"
import { askTeam } from "@/domain/gearAsk"
import type { PackedTeam } from "@/domain/gearTeam"
import type { Character } from "@/domain/good"

vi.mock("@/domain/gearAsk", () => ({ askTeam: vi.fn() }))

const hero = (key: string): Character => ({
  key,
  level: 90,
  ascension: 6,
  constellation: 0,
  talent: { auto: 1, skill: 1, burst: 1 },
})
const account = (...keys: string[]) => ({ characters: keys.map(hero), weapons: [], artifacts: [] })
const team = (key: string): PackedTeam => ({ members: [], bench: [hero(key)], givenTo: [] })
const OPTIONS = { fromOthers: false, expected: false }

/** The questions asked, each to be answered by hand. */
type Job = { resolve: (team: PackedTeam) => void; reject: (error: Error) => void; stop: () => void }
let jobs: Job[] = []
const job = (index: number) => {
  const found = jobs[index]
  if (!found) throw new Error(`only ${jobs.length} asked`)
  return found
}
const settled = () => new Promise(resolve => setTimeout(resolve, 0))

/** The store as new: what it shows is for is kept beside it. */
async function fresh() {
  vi.resetModules()
  const { useGearTeamStore } = await import("./gearTeamStore")
  return useGearTeamStore.getState
}

beforeEach(() => {
  jobs = []
  vi.mocked(askTeam)
    .mockReset()
    .mockImplementation(() => {
      const stop = vi.fn()
      const answer = new Promise<PackedTeam>((resolve, reject) => {
        jobs.push({ resolve, reject, stop })
      })
      return { answer, stop }
    })
})

describe("gearTeamStore", () => {
  it("shows only the last one asked for", async () => {
    const get = await fresh()
    get().work("1", { account: account("HuTao"), gear: EMPTY_GEAR, options: OPTIONS })
    get().work("1", {
      account: account("HuTao"),
      gear: { ...EMPTY_GEAR, kept: ["HuTao"] },
      options: OPTIONS,
    })
    expect(job(0).stop).toHaveBeenCalled()
    job(1).resolve(team("Furina"))
    job(0).resolve(team("HuTao"))
    await settled()
    expect(get()).toMatchObject({ working: false, error: null })
    expect(get().result?.bench[0]?.key).toBe("Furina")
  })

  it("keeps the last team while the next is worked out, but not another account's", async () => {
    const get = await fresh()
    get().work("1", { account: account("HuTao"), gear: EMPTY_GEAR, options: OPTIONS })
    expect(get()).toMatchObject({ result: null, working: true })
    job(0).resolve(team("HuTao"))
    await settled()
    get().work("1", { account: account("HuTao", "Furina"), gear: EMPTY_GEAR, options: OPTIONS })
    expect(get().working).toBe(true)
    expect(get().result).not.toBeNull()
    get().work("2", { account: account("Nahida"), gear: EMPTY_GEAR, options: OPTIONS })
    expect(get().result).toBeNull()
  })

  it("works out again by other default builds", async () => {
    const get = await fresh()
    const { setPresets } = await import("@/domain/gear")
    const work = () =>
      get().work("1", { account: account("HuTao"), gear: EMPTY_GEAR, options: OPTIONS })
    work()
    work()
    expect(jobs).toHaveLength(1)
    setPresets({ ...BUNDLED_PRESETS, version: "next" })
    work()
    expect(jobs).toHaveLength(2)
    expect(job(0).stop).toHaveBeenCalled()
  })

  it("does not work out again what is the same in a new snapshot", async () => {
    const get = await fresh()
    get().work("1", { account: account("HuTao"), gear: EMPTY_GEAR, options: OPTIONS })
    get().work("1", { account: account("HuTao"), gear: EMPTY_GEAR, options: OPTIONS })
    job(0).resolve(team("HuTao"))
    await settled()
    get().work("1", { account: account("HuTao"), gear: EMPTY_GEAR, options: OPTIONS })
    // Neither does a new name for a build.
    const named = (name: string) => ({
      ...EMPTY_GEAR,
      builds: {
        HuTao: [{ id: "a", name, sets: [], mains: { sands: [], goblet: [], circlet: [] } }],
      },
    })
    get().work("1", { account: account("HuTao"), gear: named("a"), options: OPTIONS })
    expect(jobs).toHaveLength(2)
    get().work("1", { account: account("HuTao"), gear: named("b"), options: OPTIONS })
    expect(jobs).toHaveLength(2)
    // Nor do the parties saved.
    const parties = [{ id: "p", name: "", members: ["HuTao"], builds: {} }]
    get().work("1", {
      account: account("HuTao"),
      gear: { ...named("b"), parties },
      options: OPTIONS,
    })
    expect(jobs).toHaveLength(2)
    get().work("1", {
      account: account("HuTao"),
      gear: named("b"),
      options: { ...OPTIONS, expected: true },
    })
    expect(jobs).toHaveLength(3)
  })

  it("keeps the last team when working it out fails, and says why", async () => {
    const get = await fresh()
    get().work("1", { account: account("HuTao"), gear: EMPTY_GEAR, options: OPTIONS })
    job(0).resolve(team("HuTao"))
    await settled()
    get().work("1", { account: account("Furina"), gear: EMPTY_GEAR, options: OPTIONS })
    job(1).reject(new Error("no memory"))
    await settled()
    expect(get()).toMatchObject({ working: false, error: "no memory" })
    expect(get().result?.bench[0]?.key).toBe("HuTao")
  })

  it("drops what is under way when stopped, and starts again when asked again", async () => {
    const get = await fresh()
    get().work("1", { account: account("HuTao"), gear: EMPTY_GEAR, options: OPTIONS })
    get().stop()
    expect(job(0).stop).toHaveBeenCalled()
    expect(get().working).toBe(false)
    job(0).resolve(team("HuTao"))
    await settled()
    expect(get().result).toBeNull()
    get().work("1", { account: account("HuTao"), gear: EMPTY_GEAR, options: OPTIONS })
    expect(jobs).toHaveLength(2)
  })
})

it("tells whose the answer is, also where another account asks the same", async () => {
  const get = await fresh()
  const question = { account: account("HuTao"), gear: EMPTY_GEAR, options: OPTIONS }
  get().work("1", question)
  job(0).resolve(team("HuTao"))
  await settled()
  expect(get().owner).toBe("1")
  get().work("2", question)
  expect(jobs).toHaveLength(1)
  expect(get()).toMatchObject({ owner: "2", working: false })
  expect(get().result).not.toBeNull()
  get().work("3", { ...question, account: account("Furina") })
  expect(get()).toMatchObject({ owner: "3", working: true, result: null })
})
