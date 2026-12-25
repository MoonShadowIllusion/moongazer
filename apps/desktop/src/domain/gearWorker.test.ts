// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { afterEach, expect, it, vi } from "vitest"
import { BUNDLED_PRESETS, EMPTY_GEAR, setPresets } from "./gear"
import { askGoals } from "./gearAsk"
import type { GearAnswer } from "./gearWorker"
import type { Character } from "./good"

afterEach(() => {
  vi.unstubAllGlobals()
  setPresets(BUNDLED_PRESETS)
})

it("goes by the default builds the page does", async () => {
  const answers: GearAnswer[] = []
  const inside = {
    onmessage: (_: { data: unknown }) => {},
    postMessage: (answer: GearAnswer) => answers.push(answer),
  }
  vi.stubGlobal("self", inside)
  await import("./gearWorker")
  const asked: unknown[] = []
  vi.stubGlobal(
    "Worker",
    class {
      postMessage = (question: unknown) => asked.push(question)
      terminate() {}
    },
  )
  const talent = { auto: 1, skill: 1, burst: 1 }
  const hero: Character = { key: "HuTao", level: 90, ascension: 6, constellation: 0, talent }
  const account = { characters: [hero], weapons: [], artifacts: [] }
  const options = { fromOthers: false, expected: false }
  const ask = () => void askGoals({ account, gear: EMPTY_GEAR, character: "HuTao", options })
  const own = BUNDLED_PRESETS.byCharacter.HuTao?.[0]
  if (!own) throw new Error("no default build")

  ask()
  const byCharacter = { HuTao: [{ ...own, id: "new", entry: "not one of miao-plugin's" }] }
  setPresets({ version: "next", updatedAt: "", byCharacter })
  ask()
  setPresets(BUNDLED_PRESETS)
  // The worker's own thread has a copy of the module: only the question tells it.
  for (const data of asked) inside.onmessage({ data })
  const [before, after] = answers.map(answer =>
    "answer" in answer && "builds" in (answer.answer ?? {}) ? answer.answer : undefined,
  ) as { builds: Record<string, { entry: string }>; entries: string[] }[]
  expect(before?.builds[own.id]).toBeDefined()
  expect(Object.keys(after?.builds ?? {})).toEqual(["new"])
  expect(after?.entries).toContain(after?.builds.new?.entry)
})
