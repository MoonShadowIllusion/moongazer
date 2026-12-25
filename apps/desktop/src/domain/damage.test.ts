// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { describe, expect, it } from "vitest"
import { type Battle, battleOf, entryNamed, type Panel, resistance } from "./damage"
import { builds as data } from "./gameBuilds"
import { BY_WEIGHTS, goalOf, presetBuilds } from "./gear"
import type { Character } from "./good"

const hero = (key: string, constellation = 0): Character => ({
  key,
  level: 90,
  ascension: 6,
  constellation,
  talent: { auto: 9, skill: 9, burst: 9 },
})
const weapon = (key: string) => ({
  key,
  level: 90,
  ascension: 6,
  refinement: 1,
  location: "",
  lock: false,
})
const PANEL: Panel = {
  hp: { base: 13000, total: 22000, percent: 30 },
  atk: { base: 900, total: 1900, percent: 60 },
  def: { base: 750, total: 1000, percent: 10 },
  mastery: 300,
  recharge: 140,
  critRate: 65,
  critDamage: 170,
  heal: 15,
  dmg: 46.6,
  physical: 0,
}
/** The entry's outcome by its place among the character's. */
const nth = (battle: Battle | undefined, index: number, panel = PANEL) => {
  const entry = battle?.entries[index]
  return battle && entry && battle.outcome(entry, panel)
}

describe("battleOf", () => {
  it("tells the stats a number is worked out with", () => {
    const battle = battleOf(hero("HuTao", 1), weapon("StaffOfHoma"), [["CrimsonWitchOfFlames", 4]])
    const outcome = nth(battle, 1)
    const fought = outcome?.fought?.()
    // Her skill turns HP into ATK, and the set adds Pyro DMG for it.
    expect(fought?.hp).toBe(PANEL.hp.total)
    expect(fought?.atk).toBeGreaterThan(PANEL.atk.total)
    expect(fought?.elemental).toBeGreaterThan(PANEL.dmg)
    expect(fought?.critRate_).toBe(outcome?.critRate)
    expect(fought?.critDMG_).toBeGreaterThanOrEqual(PANEL.critDamage)
    expect(fought?.enerRech_).toBe(PANEL.recharge)
  })

  // What miao-plugin's own code (e7fa3fe) gives for the same entry on the same panel.
  it.each([
    [
      "an entry that builds on the one before",
      "Eula",
      0,
      "SongOfBrokenPines",
      "PaleFlame",
      2,
      34540.471,
      65,
    ],
    ["a weapon's bonus to all DMG", "Ganyu", 0, "HuntersPath", "WanderersTroupe", 2, 53602.232, 85],
    [
      "Shield Strength",
      "Zhongli",
      0,
      "VortexVanquisher",
      "RetracingBolide",
      0,
      19691.856,
      undefined,
    ],
    ["Vaporize", "HuTao", 1, "StaffOfHoma", "CrimsonWitchOfFlames", 1, 34775.781, 65],
    ["a plain hit", "KamisatoAyaka", 0, "MistsplitterReforged", "BlizzardStrayer", 2, 8718.77, 100],
    ["Aggravate", "Keqing", 0, "MistsplitterReforged", "ThunderingFury", 3, 57071.042, 80],
    ["Spread", "Nahida", 0, "AThousandFloatingDreams", "DeepwoodMemories", 3, 17122.769, 68],
    ["Swirl", "KaedeharaKazuha", 0, "FreedomSworn", "ViridescentVenerer", 3, 3680.791, undefined],
    ["a Lunar reaction", "Ineffa", 0, "DragonsBane", "SilkenMoonsSerenade", 5, 11901.352, 65],
    ["a Stellar reaction", "Odette", 0, "FavoniusLance", "HeartOfTheFurnace", 1, 194498.971, 80],
    ["healing", "Bennett", 0, "AquilaFavonia", "NoblesseOblige", 2, 3930.711, undefined],
    ["a shield", "Zhongli", 0, "BlackTassel", "TenacityOfTheMillelith", 0, 16956.876, undefined],
    [
      "Energy Recharge",
      "RaidenShogun",
      2,
      "EngulfingLightning",
      "EmblemOfSeveredFate",
      0,
      45836.765,
      65,
    ],
    ["base ATK added", "Mavuika", 2, "AThousandBlazingSuns", "ObsidianCodex", 0, 22911.901, 105],
    [
      "a constellation's entry",
      "Chongyun",
      6,
      "FavoniusGreatsword",
      "NoblesseOblige",
      1,
      39412.575,
      65,
    ],
  ])(
    "works out %s as miao-plugin does",
    (_, key, constellation, wields, set, index, value, crit) => {
      const outcome = nth(battleOf(hero(key, constellation), weapon(wields), [[set, 4]]), index)
      expect(outcome?.value).toBeCloseTo(value, 2)
      expect(outcome?.critRate).toBe(crit)
    },
  )

  it("counts Ganyu's plain hits against frozen enemies, and Melt without", () => {
    const more = (key: string, set: string, count: number) => {
      const battle = battleOf(hero(key), undefined, [[set, count]])
      const panel = { ...PANEL, critRate: 5 }
      return battle?.entries.map((_, i) => (nth(battle, i, panel)?.critRate ?? 0) - 5)
    }
    // Two of arrows, one of those with Melt, one of her burst: the arrows have 20 of their own.
    expect(more("Ganyu", "BlizzardStrayer", 4)).toEqual([75, 75, 20, 55])
    expect(more("Ganyu", "BlizzardStrayer", 2)).toEqual([35, 35, 20, 15])
    expect(more("Ganyu", "WanderersTroupe", 4)).toEqual([35, 35, 20, 15])
    // The others go by miao-plugin: the resonance where it has it, and the set's 20.
    expect(more("KamisatoAyaka", "BlizzardStrayer", 4)).toEqual([35, 35, 35])
    expect(more("Kaeya", "BlizzardStrayer", 4)).toEqual([20, 20])
  })

  it("tells damage, healing and shields apart", () => {
    const kind = (key: string, index: number) =>
      nth(battleOf(hero(key), undefined, []), index)?.kind
    expect(kind("KaedeharaKazuha", 3)).toBe("damage")
    expect(kind("Bennett", 2)).toBe("heal")
    expect(kind("Zhongli", 0)).toBe("shield")
  })

  it("stops Nahida's bonuses at 1000 Elemental Mastery", () => {
    const battle = battleOf(hero("Nahida"), undefined, [])
    const crit = (mastery: number) => nth(battle, 1, { ...PANEL, mastery })?.critRate ?? 0
    expect(crit(700) - PANEL.critRate).toBeCloseTo(15)
    expect(crit(1000) - PANEL.critRate).toBeCloseTo(24)
    expect(crit(1200)).toBeCloseTo(crit(1000))
  })

  it("leaves out entries of higher constellations, and those whose number is a text", () => {
    const count = (key: string, constellation: number) =>
      battleOf(hero(key, constellation), undefined, [])?.entries.length ?? 0
    expect(count("Alyosha", 4)).toBe(count("Alyosha", 0) + 1)
    const every = battleOf(hero("Alyosha", 6), undefined, [])
    expect(every?.entries.every((_, i) => Number.isFinite(nth(every, i)?.value))).toBe(true)
  })

  it("finds an entry under the name it had at another constellation", () => {
    const at = (key: string, constellation: number) =>
      battleOf(hero(key, constellation), undefined, [])?.entries ?? []
    // Yae Miko's Sesshou Sakura gain a level, and Mualani's bite a word before its name.
    for (const [key, later] of [
      ["YaeMiko", 2],
      ["Mualani", 6],
      ["Chongyun", 6],
      ["Eula", 6],
    ] as const) {
      const now = at(key, later)
      const renamed = at(key, 0).filter(({ title }) => !now.some(entry => entry.title === title))
      expect(renamed.length).toBeGreaterThan(0)
      for (const { title } of renamed) expect(entryNamed(now, title)).toBeDefined()
    }
    expect(entryNamed(at("YaeMiko", 2), "gone")).toBeUndefined()
  })

  it("has every default build's entry at every constellation", () => {
    const missing = Object.keys(data.gearPresets).flatMap(key =>
      [0, 1, 2, 4, 6].flatMap(constellation => {
        const entries = battleOf(hero(key, constellation), undefined, [])?.entries ?? []
        return presetBuilds(key).flatMap(build => {
          const { entry } = goalOf({ key, constellation }, build)
          const there = !entry || entry === BY_WEIGHTS || entryNamed(entries, entry)
          return there ? [] : [`${build.id} of ${key} at ${constellation}`]
        })
      }),
    )
    expect(missing).toEqual([])
  })

  it("lowers damage by the enemy's RES as the game does", () => {
    expect([-20, 0, 10, 74].map(resistance)).toEqual([1.1, 1, 0.9, 0.26])
    expect(resistance(75)).toBeCloseTo(1 / 4)
    expect(resistance(100)).toBeCloseTo(1 / 5)
  })

  it("has nothing for a character without entries", () => {
    expect(battleOf(hero("Danica"), undefined, [])).toBeUndefined()
    expect(battleOf(hero("toString"), undefined, [])).toBeUndefined()
  })
})
