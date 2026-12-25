// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

// Writes apps/desktop/src/generated/names.json, the names, rarities, icons, set effects,
// material types, constellations and weapon passives of game items by GOOD key; overview.json, the
// game data the overview page needs; builds.json, constellation talent boosts, artifact main stat
// values, what character stats are computed from, and what artifacts are scored by;
// damageRules.ts, what damage is worked out by, which is code;
// collection.json, the achievements, anecdotes, furnishing sets, spincrystals, recipes, Lunar
// Arcana, quests and what fish are exchanged for; planner.json, what raising characters and weapons
// costs; activities.json, the names and types of the game's events; and
// wishes.json, the event wish banners and wish item ids; from the commits pinned in sources.json.
// Those with text are written in English too, under en/, with the same entries.
// `--update` first moves the pins to the latest commits.

import { createHash } from "node:crypto"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname, join, relative } from "node:path"
import { buildActivities } from "./activities.ts"
import {
  characters,
  type Game,
  game,
  inEnglish,
  manualCharacters,
  materials,
  sets,
  weapons,
} from "./agdItems.ts"
import { buildProfiles, textMap } from "./animeGameData.ts"
import { buildArcana } from "./arcana.ts"
import { type Builds, buildBuilds, type GearPreset } from "./builds.ts"
import { buildCollection } from "./collection.ts"
import { buildCooking } from "./cooking.ts"
import { damageEntries } from "./damageEntries.ts"
import { buildDamageRules } from "./damageRules.ts"
import { latestCommit } from "./download.ts"
import { buildDrops } from "./drops.ts"
import { buildFishing } from "./fishing.ts"
import { buildFurnishings } from "./furnishing.ts"
import {
  cities,
  offerings,
  standardFiveStars,
  theaterLevels,
  travelerNames,
  wishBanners,
} from "./manual.ts"
import { buildMarkRules } from "./miao.ts"
import { crossCheck } from "./optimizer.ts"
import { buildOverview, type Overview } from "./overview.ts"
import { buildPlanner, type Planner } from "./planner.ts"
import { buildQuests } from "./quests.ts"
import { visionNames } from "./snap.ts"
import { buildTables, type Tables } from "./tables.ts"
import { gameVersion } from "./versions.ts"
import { buildUgcItems, buildWishes, idsByName } from "./wishes.ts"

type Source = { repo: string; branch: string; commit: string }
type Sources = {
  snapMetadata: Source
  genshinOptimizer: Source
  /** With the game version it holds, where its commit message named one. */
  animeGameData: Source & { version?: string }
  miaoPlugin: Source
  /**
   * What gearPresets.json was copied from the public Moongazer-Metadata repository as: the hash
   * its server names it by, and the time of the commit there.
   */
  gearPresets: { version: string; updatedAt: string }
}

const ROOT = join(import.meta.dirname, "..", "..", "..")
const SOURCES = join(import.meta.dirname, "..", "sources.json")
const GEAR_PRESETS = join(import.meta.dirname, "..", "gearPresets.json")
const PRESET_TAGS = new Set(["damage", "support", "on-field", "off-field"])
const OUTPUT = join(ROOT, "apps", "desktop", "src", "generated")
// A much smaller table means an upstream format change, not a smaller game.
const MINIMUM: Record<keyof Tables, number> = {
  characters: 100,
  weapons: 200,
  artifactSets: 50,
  materials: 1000,
  materialTypes: 20,
}
const BUILDS_MINIMUM: Record<keyof Builds | "elements" | "markRules" | "gearPresets", number> = {
  talentBoosts: 100,
  mainStats: 5,
  artifactExp: 5,
  substatRolls: 5,
  characterStats: 100,
  characterCurves: 4,
  weaponStats: 200,
  weaponCurves: 10,
  setBonuses: 30,
  weaponBonuses: 30,
  characterBonuses: 5,
  elements: 100,
  markRules: 100,
  gearPresets: 100,
}
const COLLECTION_MINIMUM: Record<string, number> = {
  achievementGoals: 70,
  achievements: 1800,
  furnishings: 2200,
  furnishingTypes: 60,
  spincrystalAreas: 9,
  recipes: 280,
  arcana: 22,
  quests: 700,
}
const DAMAGE_RULES_MINIMUM = 120
const ACTIVITIES_MINIMUM = 300
const WISHES_MINIMUM: Record<string, number> = {
  items: 300,
  banners: 250,
  standard: 10,
  ugcItems: 1500,
}
const PLANNER_MINIMUM: Partial<Record<keyof Planner, number>> = {
  costs: 300,
  characters: 100,
  weapons: 200,
  combine: 100,
  combineMora: 100,
  openDays: 100,
  regions: 150,
}
const OVERVIEW_MINIMUM: Record<keyof Overview, number> = {
  profilePictures: 150,
  nameCards: 250,
  profileFrames: 10,
  theater: 20,
  theaterCasts: 20,
  stygian: 14,
  abyss: 100,
  abyssBlessings: 100,
  areas: 60,
  realmRates: 10,
}

const args = process.argv.slice(2)
if (args.length > 1 || (args.length === 1 && args[0] !== "--update")) {
  throw new Error("usage: node src/main.ts [--update]")
}

const sources = JSON.parse(await readFile(SOURCES, "utf8")) as Sources
const pins = [
  sources.snapMetadata,
  sources.genshinOptimizer,
  sources.animeGameData,
  sources.miaoPlugin,
]
for (const source of pins) {
  if (!/^[0-9a-f]{40}$/.test(source.commit)) throw new Error(`bad commit for ${source.repo}`)
}
if (args[0] === "--update") {
  for (const source of pins) {
    const { sha, message } = await latestCommit(source.repo, source.branch)
    source.commit = sha
    console.log(`${source.repo}: ${source.branch} is at ${sha}`)
    if (source === sources.animeGameData) {
      sources.animeGameData.version = gameVersion(message)
      console.log(`game version: ${sources.animeGameData.version ?? "not in the commit message"}`)
    }
  }
  await writeFile(SOURCES, `${JSON.stringify(sources, null, 2)}\n`)
}

const pin = sources.animeGameData
const snap = sources.snapMetadata
const [chs, english] = await Promise.all([textMap(pin, "CHS"), textMap(pin, "EN")])
const zh = game(pin, chs, english)
/** names.json's tables in `g`'s language, which Snap.Metadata calls `language`, and their ids. */
const items = async (g: Game, language: string) => {
  const profiles = await buildProfiles(g, await visionNames(snap, language))
  const { tables, ids } = buildTables({
    characters: await characters(g, profiles),
    weapons: await weapons(g),
    artifactSets: await sets(g),
    materials: await materials(g),
  })
  return { profiles, tables, ids }
}
const zhItems = await items(zh, "CHS")
const optimizer = sources.genshinOptimizer
await crossCheck(optimizer.repo, optimizer.commit, zhItems.tables)
const keys = characterKeys(zhItems.tables)
const materialKeys = new Set(Object.keys(zhItems.tables.materials))
// Neither has text, so one file serves every language.
const gameBuilds = await buildBuilds(zh, zhItems.ids)
const markRules = await buildMarkRules(sources.miaoPlugin, zhItems.ids.characters)
const builds = {
  ...gameBuilds,
  elements: Object.fromEntries(
    Object.keys(gameBuilds.characterStats).flatMap(key => {
      const element = zhItems.tables.characters[key]?.element ?? travelerElement(key)
      return element ? [[key, element]] : []
    }),
  ),
  markRules,
  gearPresets: JSON.parse(await readFile(GEAR_PRESETS, "utf8")) as Record<string, GearPreset[]>,
  gearPresetsSource: sources.gearPresets,
}
const presetsHash = createHash("sha256").update(sortedJson(builds.gearPresets)).digest("hex")
if (presetsHash !== builds.gearPresetsSource.version) {
  throw new Error(`gearPresets.json is ${presetsHash}: update its version and time in sources.json`)
}
const nameByKey = (table: Record<string, { name: string }>) =>
  new Map(Object.entries(table).map(([key, entry]) => [key, entry.name]))
const damageRules = await buildDamageRules(sources.miaoPlugin, zhItems.ids.characters, {
  weapons: nameByKey(zhItems.tables.weapons),
  artifactSets: nameByKey(zhItems.tables.artifactSets),
})
const titles = new Set([...damageRules.titles.values()].flat())
const unnamed = [...titles].filter(title => !(title in damageEntries))
if (unnamed.length > 0) console.log(`warning: damage entries with no English name: ${unnamed}`)
if (damageRules.titles.size < DAMAGE_RULES_MINIMUM) {
  throw new Error(`only ${damageRules.titles.size} characters with damage rules`)
}
for (const [key, list] of Object.entries(builds.gearPresets)) {
  if (!(key in gameBuilds.characterStats)) throw new Error(`default builds for unknown ${key}`)
  for (const { id, set, sets, pieces, entry, tags = [] } of list) {
    const unknown = tags.find(tag => !PRESET_TAGS.has(tag))
    if (unknown !== undefined) throw new Error(`${id} of ${key} has unknown tag ${unknown}`)
    // Both or neither, as every reader of the file takes them.
    if (sets !== undefined || pieces !== undefined) {
      const whole = Array.isArray(sets) && sets.length > 1 && new Set(sets).size === sets.length
      if (!whole || (pieces !== 2 && pieces !== 4)) {
        throw new Error(`${id} of ${key} needs two different sets or more and 2 or 4 pieces`)
      }
    }
    const worn = (sets ?? [set]).find(one => !Object.hasOwn(zhItems.tables.artifactSets, one))
    if (worn !== undefined) throw new Error(`${id} of ${key} wears unknown ${worn}`)
    if (entry && entry !== "weights" && !damageRules.titles.get(key)?.includes(entry)) {
      throw new Error(`${id} of ${key} goes by an entry miao-plugin does not have: ${entry}`)
    }
  }
}
const planner = await buildPlanner(zh, zhItems.ids, materialKeys)
/** What raising characters, custom ones too, and weapons spends, whose drops the planner names. */
const spent = new Set([
  ...planner.costs.flat().flatMap(cost => Object.keys(cost)),
  ...planner.families.weekly.flat(),
])
// By the Chinese names the hand-written lists use.
const wishIds = (names: string[]) => idsByName(zhItems.tables, zhItems.ids, names)
const standard = wishIds(standardFiveStars)
const banners = wishBanners.map(banner => ({
  ...banner,
  UpOrangeList: wishIds(banner.UpOrangeList),
  UpPurpleList: wishIds(banner.UpPurpleList),
}))

/**
 * Each file in `g`'s language, which Snap.Metadata calls `language`, by its path under `dir`,
 * with the counts of its tables.
 */
const localized = async (
  g: Game,
  { profiles, tables, ids }: typeof zhItems,
  dir: string,
  language: string,
): Promise<[string, string, object][]> => {
  const collection = {
    ...(await buildCollection(snap, pin.version, g, keys)),
    ...(await buildFurnishings(pin, g, ids.characters, materialKeys)),
    ...(await buildCooking(g, ids.characters, materialKeys)),
    ...(await buildArcana(g)),
    ...(await buildQuests(g, new Set(keys.values()), new Set(Object.keys(tables.weapons)))),
    ...(await buildFishing(g, ids.weapons, materialKeys)),
  }
  for (const [key, entry] of Object.entries(await manualCharacters(g, profiles, travelerNames))) {
    if (key in tables.characters) throw new Error(`manual character ${key} is also in the game's`)
    tables.characters[key] = entry
  }
  const overview = await buildOverview(snap, g, ids.characters)
  const activities = await buildActivities(g)
  const drops = await buildDrops(snap, g, language, spent)
  const wishes = {
    ...(await buildWishes(
      snap,
      language,
      ids,
      standard,
      banners.map(banner => ({ ...banner, Name: g.manual(banner.Name) })),
    )),
    ugcItems: await buildUgcItems(g),
  }
  const manual = (texts: Record<string, string>) =>
    Object.fromEntries(Object.entries(texts).map(([id, text]) => [id, g.manual(text)]))
  return [
    [
      join(dir, "names.json"),
      count(tables, MINIMUM),
      {
        sources: {
          snapMetadata: sources.snapMetadata.commit,
          genshinOptimizer: sources.genshinOptimizer.commit,
          animeGameData: sources.animeGameData.commit,
        },
        ...tables,
        drops,
        damageEntries: language === "EN" ? damageEntries : {},
      },
    ],
    [
      join(dir, "overview.json"),
      count(overview, OVERVIEW_MINIMUM),
      {
        sources: { animeGameData: sources.animeGameData.commit },
        ...overview,
        cities: Object.fromEntries(
          Object.entries(cities).map(([id, city]) => [id, { ...city, name: g.manual(city.name) }]),
        ),
        offerings: manual(offerings),
        theaterLevels: manual(theaterLevels),
      },
    ],
    [
      join(dir, "collection.json"),
      count(collection, COLLECTION_MINIMUM),
      {
        sources: {
          snapMetadata: sources.snapMetadata.commit,
          animeGameData: sources.animeGameData.commit,
        },
        ...collection,
      },
    ],
    [
      join(dir, "activities.json"),
      count({ activities }, { activities: ACTIVITIES_MINIMUM }),
      { sources: { animeGameData: sources.animeGameData.commit }, activities },
    ],
    [
      join(dir, "wishes.json"),
      count(wishes, WISHES_MINIMUM),
      {
        sources: {
          snapMetadata: sources.snapMetadata.commit,
          animeGameData: sources.animeGameData.commit,
        },
        ...wishes,
      },
    ],
  ]
}

const en = inEnglish(zh)
// All are checked before any is written, so a failed run leaves no mismatched set.
const files: [string, string, object][] = [
  ...(await localized(zh, zhItems, OUTPUT, "CHS")),
  ...(await localized(en, await items(en, "EN"), join(OUTPUT, "en"), "EN")),
  [join(OUTPUT, "builds.json"), count(builds, BUILDS_MINIMUM), builds],
  [
    join(OUTPUT, "planner.json"),
    count(planner, PLANNER_MINIMUM),
    { sources: { animeGameData: sources.animeGameData.commit }, ...planner },
  ],
]
for (const [file, counts, value] of files) await write(file, counts, value)
await writeText(
  join(OUTPUT, "damageRules.ts"),
  `${damageRules.titles.size} characters with damage rules`,
  damageRules.source,
)

/** "TravelerPyro" to "pyro": the game has one entry for them all. */
function travelerElement(key: string) {
  return /^Traveler(\w+)$/.exec(key)?.[1]?.toLowerCase()
}

/** GOOD keys by Chinese name, of the game's characters; a name two share is left out. */
function characterKeys(tables: Tables): Map<string, string> {
  const keys = new Map<string, string>()
  const shared = new Set<string>()
  for (const [key, entry] of Object.entries(tables.characters)) {
    if (keys.has(entry.name)) shared.add(entry.name)
    keys.set(entry.name, key)
  }
  for (const name of shared) keys.delete(name)
  return keys
}

function count(output: object, minimum: Record<string, number>): string {
  return Object.entries(output)
    .map(([kind, table]) => {
      const size = typeof table === "number" ? table : Object.keys(table).length
      const least = minimum[kind] ?? 0
      if (size < least) throw new Error(`only ${size} ${kind}, expected at least ${least}`)
      return `${size} ${kind}`
    })
    .join(", ")
}

async function write(file: string, counts: string, value: object): Promise<void> {
  await writeText(file, counts, `${sortedJson(value)}\n`)
}

function sortedJson(value: object): string {
  return JSON.stringify(value, (_key, item: unknown) =>
    typeof item === "object" && item !== null && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)))
      : item,
  )
}

async function writeText(file: string, counts: string, content: string): Promise<void> {
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, content)
  console.log(counts)
  console.log(`wrote ${relative(ROOT, file)} (${Buffer.byteLength(content)} bytes)`)
}
