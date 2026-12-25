// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { beforeEach, expect, it, vi } from "vitest"
import { checkNpcap, getSyncSettings } from "@/lib/backend/sync"
import { needsNoPermission, useCaptureMethodStore } from "./captureMethodStore"

vi.mock("@/lib/backend/sync", () => ({
  checkNpcap: vi.fn(),
  getSyncSettings: vi.fn(),
}))

const settings = {
  autoStart: false,
  wishAutoRead: false,
  captureMethod: "npcap",
  npcapInstalled: true,
  npcapAdminOnly: false,
} as const
const get = useCaptureMethodStore.getState

beforeEach(() => {
  vi.resetAllMocks()
  useCaptureMethodStore.setState(useCaptureMethodStore.getInitialState(), true)
})

it("needs no permission only for an Npcap open to everyone", async () => {
  expect(needsNoPermission(get())).toBe(false)
  vi.mocked(getSyncSettings).mockResolvedValue(settings)
  await get().load()
  expect(needsNoPermission(get())).toBe(true)
  for (const method of ["auto", "pktmon", "compatible"] as const) {
    expect(needsNoPermission({ ...get(), method })).toBe(false)
  }
})

it("sees at once that an Npcap just installed is for administrators only", async () => {
  useCaptureMethodStore.setState({ method: "npcap" })
  vi.mocked(checkNpcap).mockResolvedValue(true)
  vi.mocked(getSyncSettings).mockResolvedValue({ ...settings, npcapAdminOnly: true })
  await get().recheck()
  expect(get().npcapInstalled).toBe(true)
  expect(needsNoPermission(get())).toBe(false)
})
