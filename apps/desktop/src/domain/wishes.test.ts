// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import {
  BANNERS,
  bannerOf,
  bannerPulls,
  featuredHistory,
  isStandard,
  itemIdOf,
  itemOf,
  itemPulls,
  lastFeatured,
  latestVersion,
  misfiledIds,
  pullsByPool,
  RADIANCE_FROM,
  radianceEdit,
  radianceLock,
  rankOf,
  summarize,
  summarizeAll,
  type WishRecord,
} from "./wishes"

// A character banner after 5.0 with one featured five-star, and a standard five-star character.
const banner = BANNERS.find(
  b => b.type === 301 && b.from > RADIANCE_FROM + 100 * 86_400_000 && b.up5.length === 1,
)
const standard = [10000016, 10000003, 10000041].find(isStandard)
if (!banner || standard === undefined) throw new Error("the bundled data has no such banner")
const featured = banner.up5[0] ?? 0
// The character event's second banner of the same time, and its featured five-star.
const otherBanner = BANNERS.find(
  b => b.type === 400 && b.from === banner.from && !b.up5.includes(featured),
)
const theirs = otherBanner?.up5[0]
if (!otherBanner || theirs === undefined) throw new Error("the bundled data has no such banner")

let nextId = 1
/** `filler` three-stars and then one of `rank`, on `gachaType` within the banner. */
function wishes(filler: number, rank: number, itemId: number, gachaType = 301): WishRecord[] {
  const list: WishRecord[] = []
  for (let i = 0; i <= filler; i++) {
    const last = i === filler
    list.push({
      id: String(nextId++),
      gachaType,
      itemId: last ? itemId : 11301,
      rank: last ? rank : 3,
      time: banner?.from ?? 0,
      name: "",
    })
  }
  return list
}

describe("item ranks", () => {
  it("come from the item id, and 0 for an id the data does not know", () => {
    expect(rankOf(10_000_002)).toBe(5)
    expect(rankOf(11_301)).toBe(3)
    expect(rankOf(0)).toBe(0)
    expect(rankOf(99_999_999)).toBe(0)
  })
})

describe("wish pools", () => {
  it("counts pity per pool and rank, and tags a lost 50/50 and its guarantee", () => {
    const records = [
      ...wishes(9, 4, 11401),
      ...wishes(60, 5, standard),
      ...wishes(5, 4, 11402, 200),
      ...wishes(20, 5, featured, 400),
    ]
    const pulls = pullsByPool(records)
    const fives = pulls.character.filter(p => p.rank === 5)
    expect(fives.map(p => [p.pity, p.tag])).toEqual([
      [71, "lost"],
      [21, "guaranteed"],
    ])
    expect(pulls.character.find(p => p.rank === 4)?.pity).toBe(10)
    expect(pulls.standard.find(p => p.rank === 4)?.pity).toBe(6)
    const summary = summarize("character", pulls.character)
    expect(summary.total).toBe(92)
    expect(summary.pity).toBe(0)
    expect(summary.guaranteed).toBe(false)
    expect(summary.radiance).toBe(2)
    expect(summary.average).toBe(46)
    expect(summary.averageUp).toBe(92)
  })

  it("wins the 50/50 by Capturing Radiance once the counter, starting at 1, reaches 3", () => {
    const records = [
      ...wishes(0, 5, standard),
      ...wishes(0, 5, featured),
      ...wishes(0, 5, standard),
      ...wishes(0, 5, featured),
    ]
    let summary = summarize("character", pullsByPool(records).character)
    expect(summary.radiance).toBe(3)
    expect(summary.guaranteed).toBe(false)
    const tags = pullsByPool([...records, ...wishes(10, 5, featured)]).character.flatMap(p =>
      p.tag ? [p.tag] : [],
    )
    expect(tags).toEqual(["lost", "guaranteed", "lost", "guaranteed", "radiance"])
    summary = summarize("character", pullsByPool([...records, ...wishes(0, 5, featured)]).character)
    expect(summary.radiance).toBe(1)
  })

  it("goes by the game on Capturing Radiance, over the counter and a guarantee", () => {
    for (const by of ["game", "marked"] as const) {
      const radiant = wishes(0, 5, featured).map(r => ({ ...r, radiance: by }))
      for (const before of [[], wishes(0, 5, standard)]) {
        const pulls = pullsByPool([...before, ...radiant]).character
        expect(pulls.at(-1)?.tag).toBe("radiance")
        const summary = summarize("character", pulls)
        expect([summary.radiance, summary.guaranteed]).toEqual([1, false])
        expect(
          pullsByPool([...before, ...radiant, ...wishes(0, 5, standard)]).character.at(-1)?.tag,
        ).toBe("lost")
      }
    }
  })

  it("lets the user change Capturing Radiance on a character five-star since 5.0, and take it back", () => {
    const records = [
      ...wishes(0, 5, featured),
      ...wishes(0, 5, standard),
      ...wishes(0, 5, featured),
      ...wishes(0, 5, featured, 302),
    ]
    const edits = (list: WishRecord[]) => {
      const pulls = pullsByPool(list)
      return [...pulls.character, ...pulls.weapon]
        .filter(p => p.rank === 5)
        .map(p => [p.tag, radianceEdit(p)])
    }
    expect(edits(records)).toEqual([
      ["won", "mark"],
      ["lost", undefined],
      ["guaranteed", undefined],
      ["won", undefined],
    ])
    const by = (radiance: "game" | "marked" | "unmarked") =>
      records.map((r, i) => (i === 0 ? { ...r, radiance } : r))
    expect(edits(by("marked"))[0]).toEqual(["radiance", "restore"])
    expect(edits(by("unmarked"))[0]).toEqual(["won", "restore"])
    expect(edits(by("game"))[0]).toEqual(["radiance", undefined])
    const old = wishes(0, 5, featured).map(r => ({ ...r, time: RADIANCE_FROM - 1 }))
    const live = wishes(0, 5, featured).map(r => ({ ...r, live: true as const }))
    expect([...edits(old), ...edits(live)]).toEqual([
      ["won", undefined],
      ["won", undefined],
    ])
  })

  it("says why a character UP five-star's Capturing Radiance cannot be changed", () => {
    const records = [
      ...wishes(0, 5, standard),
      ...wishes(0, 5, featured),
      ...wishes(0, 5, featured),
      ...wishes(0, 5, featured, 302),
    ]
    const old = wishes(0, 5, featured).map(r => ({ ...r, time: RADIANCE_FROM - 1 }))
    const live = wishes(0, 5, featured).map(r => ({ ...r, live: true as const }))
    const locks = (list: WishRecord[]) => {
      const pulls = pullsByPool(list)
      return [...pulls.character, ...pulls.weapon].filter(p => p.rank === 5).map(radianceLock)
    }
    expect(locks(records)).toEqual([undefined, "guaranteed", undefined, undefined])
    expect([...locks(old), ...locks(live)]).toEqual(["early", "live"])
    const game = records.map((r, i) => (i === 1 ? { ...r, radiance: "game" as const } : r))
    expect(locks(game)[1]).toBeUndefined()
  })

  it("lets the user say the counter's Capturing Radiance was a plain won 50/50", () => {
    const records = [
      ...wishes(0, 5, standard),
      ...wishes(0, 5, featured),
      ...wishes(0, 5, standard),
      ...wishes(0, 5, featured),
      ...wishes(0, 5, featured),
    ]
    const last = (list: WishRecord[]) => pullsByPool(list).character.at(-1)
    const counted = last(records)
    if (!counted) throw new Error("no pull")
    expect([counted.tag, radianceEdit(counted)]).toEqual(["radiance", "unmark"])
    const unmarked = records.map((r, i) => (i === 4 ? { ...r, radiance: "unmarked" as const } : r))
    expect(last(unmarked)?.tag).toBe("won")
    expect(summarize("character", pullsByPool(unmarked).character).radiance).toBe(2)
  })

  it("a won 50/50 takes 1 off the counter, not below 0", () => {
    const records = [
      ...wishes(0, 5, standard),
      ...wishes(0, 5, featured),
      ...wishes(0, 5, featured),
      ...wishes(0, 5, standard),
    ]
    const summary = summarize("character", pullsByPool(records).character)
    expect(summary.radiance).toBe(2)
    expect(summary.guaranteed).toBe(true)
    const wins = [...wishes(0, 5, featured), ...wishes(0, 5, featured)]
    expect(summarize("character", pullsByPool(wins).character).radiance).toBe(0)
  })

  it("tags a standard five-star after a lost one as lost, not guaranteed (records missing)", () => {
    const records = [...wishes(9, 5, standard), ...wishes(9, 5, standard)]
    const pulls = pullsByPool(records).character
    expect(pulls.flatMap(p => (p.tag ? [p.tag] : []))).toEqual(["lost", "lost"])
    const summary = summarize("character", pulls)
    expect(summary.guaranteed).toBe(true)
    expect(summary.averageUp).toBeUndefined()
    const next = pullsByPool([...records, ...wishes(9, 5, featured)]).character
    expect(next.at(-1)?.tag).toBe("guaranteed")
  })

  it("counts the other banner's featured five-star as won when an export wrote it as 301", () => {
    const [first, second] = pullsByPool([
      ...wishes(0, 5, theirs),
      ...wishes(0, 5, standard),
    ]).character
    expect([first?.tag, second?.tag]).toEqual(["won", "lost"])
    expect(first && bannerOf(first)).toBe(otherBanner)
    expect(second && bannerOf(second)).toBe(banner)
  })

  it("counts a five-star not featured at its time but not standard as won", () => {
    // Some exports fill old history in at one made-up time.
    const elsewhere = BANNERS.flatMap(b => b.up5).find(
      id => !isStandard(id) && !BANNERS.some(b => b.from === banner.from && b.up5.includes(id)),
    )
    if (elsewhere === undefined) throw new Error("the bundled data has no such five-star")
    const tags = pullsByPool([...wishes(0, 5, elsewhere), ...wishes(0, 5, standard)]).character.map(
      p => p.tag,
    )
    expect(tags).toEqual(["won", "lost"])
  })

  it("finds the second banner's wish an export wrote as 301 by its five-star", () => {
    const at = (time: number, itemId: number, rank: number): WishRecord => ({
      id: String(nextId++),
      gachaType: 301,
      itemId,
      rank,
      time,
      name: "",
    })
    const tenPull = banner.from + 60_000
    const records = [
      at(banner.from, 11301, 3),
      ...Array.from({ length: 9 }, () => at(tenPull, 11301, 3)),
      at(tenPull, theirs, 5),
      at(tenPull + 60_000, standard, 5),
    ]
    expect(misfiledIds(records)).toEqual(records.slice(1, 11).map(r => r.id))
    expect(misfiledIds(wishes(9, 5, featured))).toEqual([])
    expect(misfiledIds(records.map(r => ({ ...r, live: true as const })))).toEqual([])
  })

  it("lists every pool, the novice wish counting wishes made", () => {
    const all = summarizeAll(wishes(7, 4, 11401, 100))
    expect(all.map(s => s.key)).toEqual(["character", "weapon", "chronicled", "standard", "novice"])
    expect(all[4]?.pity).toBe(8)
    expect(all[0]?.total).toBe(0)
  })

  it("puts each wish on its banner and carries a banner's pity on", () => {
    const records = [...wishes(30, 3, 11301)]
    const own = bannerPulls(records).find(b => b.banner === banner)
    expect(own?.pulls).toBe(31)
    expect(own?.carried).toBe(31)
    expect(own?.gotUp).toBe(false)
  })

  it("counts a banner's four-stars by item, the featured first", () => {
    const up4 = banner.up4[0] ?? 0
    const records = [...wishes(3, 4, 11401), ...wishes(3, 4, up4), ...wishes(3, 4, 11401)]
    const own = bannerPulls(records).find(b => b.banner === banner)
    expect(own?.fours).toBe(3)
    expect(own?.fourItems.map(i => [i.itemId, i.count, i.up])).toEqual([
      [up4, 1, true],
      [11401, 2, false],
    ])
  })
})

describe("one item's pulls", () => {
  it("lists them newest first with their pity, across pools", () => {
    const id = itemIdOf("characters", "Xiangling")
    if (id === undefined) throw new Error("no item id for Xiangling")
    const records = [...wishes(3, 4, id), ...wishes(5, 4, 11401), ...wishes(2, 4, id, 200)].map(
      (record, index) => ({ ...record, id: String(index + 1), time: index }),
    )
    const pulls = itemPulls(records, id)
    expect(pulls.map(pull => pull.pool)).toEqual(["standard", "character"])
    expect(pulls.every(pull => pull.itemId === id)).toBe(true)
    expect(itemPulls(records, 0)).toEqual([])
  })

  it("has no item for characters wishes do not give, and knows the last banner", () => {
    expect(itemIdOf("characters", "TravelerAnemo")).toBeUndefined()
    const banner = BANNERS.findLast(b => b.type !== 500 && b.up5.length > 0)
    expect(lastFeatured(banner?.up5[0] ?? 0)?.version).toBe(banner?.version)
    expect(lastFeatured(0)).toBeUndefined()
  })
})

describe("banner data", () => {
  it("knows its items and the latest version", () => {
    expect(itemOf(featured)?.kind).toBe("characters")
    expect(itemOf(standard)?.kind).toBe("characters")
    expect(latestVersion().version).toMatch(/^\d+\.\d+$/)
  })

  it("lists each featured item's banners once per half", () => {
    const history = featuredHistory()
    const item = history.find(h => h.itemId === featured)
    expect(item?.rank).toBe(5)
    const keys = item?.times.map(t => `${t.version}-${t.half}`) ?? []
    expect(new Set(keys).size).toBe(keys.length)
  })

  it("counts the chronicled wish's five-stars, not its four-stars", () => {
    const chronicled = BANNERS.find(b => b.type === 500)
    const five = chronicled?.up5.find(id => !isStandard(id))
    const four = chronicled?.up4.find(
      id => !BANNERS.some(b => b.type !== 500 && b.up4.includes(id)),
    )
    if (!chronicled || five === undefined)
      throw new Error("the bundled data has no chronicled wish")
    const history = featuredHistory()
    expect(history.find(h => h.itemId === five)?.times.some(t => t.chronicled)).toBe(true)
    if (four !== undefined) expect(history.some(h => h.itemId === four)).toBe(false)
  })
})
