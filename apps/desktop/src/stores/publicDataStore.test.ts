// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { afterEach, describe, expect, it, vi } from "vitest"
import { BUNDLED_PRESETS, presetBuilds, setPresets } from "@/domain/gear"
import { onManifestCheck, publicIndex } from "@/lib/backend/publicData"
import { usePublicDataStore, watchPublicData } from "./publicDataStore"

vi.mock("@/lib/backend/publicData", () => ({ publicIndex: vi.fn(), onManifestCheck: vi.fn() }))

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  setPresets(BUNDLED_PRESETS)
  usePublicDataStore.setState(s => ({
    ...usePublicDataStore.getInitialState(),
    check: s.check + 1,
  }))
  vi.clearAllMocks()
})

describe("public index store", () => {
  it("keeps the local copy on unchanged data and observes a check during a read", async () => {
    const store = usePublicDataStore
    const read = vi.mocked(publicIndex)
    const first = store.getState().check
    read.mockResolvedValueOnce({ markers: { "101": [15] } }).mockImplementationOnce(async () => {
      store.setState({ check: first + 1 })
      expect(store.getState().reading.spincrystals).toBe(true)
      return null
    })
    await store.getState().load("spincrystals", first)
    expect(store.getState().reading.spincrystals).toBe(false)
    expect(store.getState().markers["101"]).toEqual([15])
    read.mockResolvedValueOnce({ markers: { "101": [16] } })
    await store.getState().load("spincrystals")
    expect(store.getState().markers["101"]).toEqual([16])
  })

  it("checks in the tray without prefetching any body and refreshes just the visible index", async () => {
    vi.mocked(onManifestCheck).mockResolvedValue(() => {})
    watchPublicData()
    const checked = vi.mocked(onManifestCheck).mock.calls[0]?.[0]
    if (!checked) throw new Error("missing manifest listener")
    const read = vi.mocked(publicIndex)
    const { load } = usePublicDataStore.getState()
    const tab = { hidden: true }
    vi.stubGlobal("document", tab)
    checked()
    await load("spincrystals")
    expect(read).not.toHaveBeenCalled()
    tab.hidden = false
    read.mockResolvedValueOnce(null).mockResolvedValueOnce({ markers: { "101": [15] } })
    await load("spincrystals")
    await load("spincrystals")
    expect(read).toHaveBeenCalledTimes(2)
    checked()
    expect(read).toHaveBeenCalledTimes(2)
    read.mockResolvedValueOnce({ markers: { "101": [75] } })
    await load("spincrystals")
    expect(usePublicDataStore.getState().markers["101"]).toEqual([75])
    expect(read.mock.calls.every(([kind]) => kind === "spincrystals")).toBe(true)
  })

  it("does not fetch in the background if the user hides the window during a disk read", async () => {
    const tab = { hidden: false }
    vi.stubGlobal("document", tab)
    const read = vi.mocked(publicIndex)
    read.mockImplementationOnce(async () => {
      tab.hidden = true
      return { markers: { "101": [15] } }
    })
    const { load } = usePublicDataStore.getState()
    await load("spincrystals")
    expect(read).toHaveBeenCalledTimes(1)
    tab.hidden = false
    read.mockResolvedValueOnce({ markers: { "101": [76] } })
    await load("spincrystals")
    expect(read).toHaveBeenLastCalledWith("spincrystals", true)
  })

  it("shares an in-flight read and keeps the local map if offline", async () => {
    const read = vi.mocked(publicIndex)
    read
      .mockResolvedValueOnce({ markers: { "101": [15] } })
      .mockRejectedValueOnce(new Error("offline"))
    const { load } = usePublicDataStore.getState()
    await Promise.all([load("spincrystals"), load("spincrystals")])
    expect(read.mock.calls).toEqual([
      ["spincrystals", false],
      ["spincrystals", true],
    ])
    expect(usePublicDataStore.getState().markers["101"]).toEqual([15])
    expect(usePublicDataStore.getState().failed.spincrystals).toBe(true)
  })

  it("recovers from a first offline visit without uploading account details", async () => {
    vi.useFakeTimers()
    const read = vi.mocked(publicIndex)
    const { load } = usePublicDataStore.getState()
    read.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("offline"))
    await load("characters")
    expect(Object.keys(usePublicDataStore.getState().guides)).toHaveLength(0)
    vi.advanceTimersByTime(6 * 60 * 1000)
    read
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ guides: { 10001: { miyoushe_id: null, hoyolab_id: "42" } } })
    await load("characters")
    expect(usePublicDataStore.getState().failed.characters).toBe(false)
    expect(usePublicDataStore.getState().guides["10001"]?.hoyolab_id).toBe("42")
    expect(read).toHaveBeenLastCalledWith("characters", true)
  })

  it("goes by the newer of the server's default gear builds and its own", async () => {
    const index = (version: string, days: number) => ({
      gear: {
        version,
        updatedAt: new Date(Date.parse(BUNDLED_PRESETS.updatedAt) + days * 864e5).toISOString(),
        presets: { HuTao: [{ id: version, set: "GladiatorsFinale", mains, weights: {} }] },
      },
    })
    const mains = presetBuilds("Furina")[0]?.mains
    const first = () => presetBuilds("HuTao")[0]?.id
    const own = first()
    const store = usePublicDataStore
    const read = vi.mocked(publicIndex)
    // The copy on disk is from before this version, and the server cannot be reached.
    read.mockResolvedValueOnce(index("old", -1)).mockRejectedValueOnce(new Error("offline"))
    await store.getState().load("gear")
    expect(first()).toBe(own)
    expect(store.getState()).toMatchObject({
      presets: BUNDLED_PRESETS.version,
      failed: { gear: true },
    })
    store.setState(s => ({ check: s.check + 1 }))
    read.mockResolvedValueOnce(index("old", -1)).mockResolvedValueOnce(index("new", 1))
    await store.getState().load("gear")
    expect(first()).toBe("new")
    expect(store.getState()).toMatchObject({ presets: "new", failed: { gear: false } })
    store.setState(s => ({ check: s.check + 1 }))
    read.mockResolvedValueOnce(null)
    await store.getState().load("gear")
    expect(first()).toBe("new")
    expect(read).toHaveBeenLastCalledWith("gear", true)
  })

  it.each(["spincrystals", "characters"] as const)(
    "retains the downloaded %s index when the next refresh fails",
    async kind => {
      vi.useFakeTimers()
      const store = usePublicDataStore
      const read = vi.mocked(publicIndex)
      const data =
        kind === "spincrystals"
          ? { markers: { "101": [16] } }
          : { guides: { "10001": { miyoushe_id: "43", hoyolab_id: null } } }
      read.mockResolvedValueOnce(null).mockResolvedValueOnce(data)
      await store.getState().load(kind)

      vi.advanceTimersByTime(6 * 60 * 1000)
      read.mockRejectedValueOnce(new Error("offline"))
      await store.getState().load(kind)
      expect(read.mock.calls).toEqual([
        [kind, false],
        [kind, true],
        [kind, true],
      ])
      expect(store.getState()).toMatchObject(data)
      expect(store.getState().failed[kind]).toBe(true)
    },
  )
})
