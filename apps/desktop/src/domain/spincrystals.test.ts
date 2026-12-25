// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { parseAccount } from "./account"
import {
  listedSpincrystals,
  SPINCRYSTAL_AREAS,
  SPINCRYSTALS,
  spincrystalView,
} from "./spincrystals"

const [a, b] = SPINCRYSTALS
if (!a || !b) throw new Error("the bundled table has no spincrystals")

describe("spincrystalView", () => {
  it("joins public locations locally without changing ownership", () => {
    const account = parseAccount({ format: "GOOD", materials: { [b.key]: 1 } })
    const plain = spincrystalView(account)
    const linked = spincrystalView(account, { [b.id]: [17, 23], 999999999: [1] })
    expect(linked.rows.length).toBe(plain.rows.length)
    expect(linked.bag).toBe(plain.bag)
    expect(linked.rows.find(row => row.info.id === b.id)?.markers).toEqual([17, 23])
    expect(linked.rows.find(row => row.info.id === a.id)?.markers).toEqual([])
  })

  it("has the game's 214, each in an area", () => {
    expect(SPINCRYSTALS.length).toBeGreaterThanOrEqual(214)
    const areas = new Set(SPINCRYSTAL_AREAS.map(x => x.id))
    expect(SPINCRYSTALS.every(c => areas.has(c.area))).toBe(true)
  })

  it("tells placed in the realm from held in the bag", () => {
    const view = spincrystalView(
      parseAccount({
        format: "GOOD",
        materials: { [b.key]: 1 },
        gi_collections: { spincrystals: [a.id] },
      }),
    )
    expect(view.rows.find(r => r.info.id === a.id)?.status).toBe("placed")
    expect(view.rows.find(r => r.info.id === b.id)?.status).toBe("bag")
    expect([view.placed, view.bag, view.realmRead]).toEqual([1, 1, true])
  })

  it("reads the bag alone when the export lists none placed", () => {
    const view = spincrystalView(parseAccount({ format: "GOOD", materials: { [a.key]: 1 } }))
    expect([view.placed, view.bag, view.realmRead]).toEqual([0, 1, false])
  })
})

describe("listedSpincrystals", () => {
  const view = spincrystalView(parseAccount({ format: "GOOD" }))
  const ids = (query: string) => listedSpincrystals(view, [], [], query).map(r => r.info.id)
  const sung = SPINCRYSTALS.find(info => info.song && info.hint)
  const { song, hint } = sung ?? {}
  if (!sung || !song || !hint) throw new Error("the bundled table has no titled spincrystal")

  it("finds a spincrystal by its number, song title or where it is found, in any case", () => {
    expect(ids(sung.label)).toContain(sung.id)
    expect(ids(` ${song.toUpperCase()} `)).toContain(sung.id)
    expect(ids(hint)).toContain(sung.id)
    expect(ids("no song is called this")).toEqual([])
  })

  it("keeps every row with no search", () => {
    expect(ids("")).toHaveLength(SPINCRYSTALS.length)
  })
})
