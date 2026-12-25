// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/**
 * The artifact builds a player keeps for a character: the sets to pick from, and the main stats
 * sands, goblet and circlet may have. With them, saved per account: the build each character is
 * geared by, the player's own stat weights, the tiers characters are ranked in to pick their
 * pieces, the pieces pinned to a character, the characters whose pieces stay as they are, and the
 * player's parties.
 */

import { WEIGHTED } from "./artifactMark"
import type { Weights } from "./artifactMarkCharacters"
import { elementOf, wielderKey } from "./builds"
import { builds as data } from "./gameBuilds"
import { type Marks, parseMarks } from "./gearMarks"
import { type Pins, parsePins } from "./gearPins"
import type { Artifact, Character, SlotKey } from "./good"

export const MAIN_SLOTS = ["sands", "goblet", "circlet"] as const
export type MainSlot = (typeof MAIN_SLOTS)[number]

export type GearBuild = {
  id: string
  /** The player's name for it; empty for a build named by its sets. */
  name: string
  /** The sets to pick from; none for any. */
  sets: string[]
  /**
   * How they are worn: 4 for four pieces of any one of them, 2 for two pieces each of any two. One
   * saved without it wears a single set as four pieces and two sets as two and two.
   */
  pieces?: 4 | 2
  /** The main stats each slot may have; none for any. */
  mains: Record<MainSlot, string[]>
  /**
   * What its pieces are picked by: the title of an entry of miao-plugin's, or BY_WEIGHTS. Left
   * out to follow the default.
   */
  entry?: string
  /** The range each stat on the panel has to be in; what it leaves out follows the default. */
  limits?: Limits
}

/** Picks pieces by stat weights instead of an entry. */
export const BY_WEIGHTS = "weights"
/** The points of a roll of a stat with full weight, for BY_WEIGHTS. */
export const ROLL_POINTS = 100

/** The panel's stats a build can set a range for; `elemental` is DMG of the character's element. */
export const LIMIT_STATS = [
  "hp",
  "atk",
  "def",
  "eleMas",
  "critRate_",
  "critDMG_",
  "enerRech_",
  "heal_",
  "elemental",
  "physical_dmg_",
] as const
export type LimitStat = (typeof LIMIT_STATS)[number]
export type Limit = {
  /** Null for none where the default has one. */
  min?: number | null
  max?: number
}
export type Limits = Partial<Record<LimitStat, Limit>>
/** The highest a range can be set to: well past what the game allows. */
export const limitTop = (stat: LimitStat) =>
  stat === "hp"
    ? 99999
    : stat === "critRate_"
      ? 100
      : stat.endsWith("_") || stat === "elemental"
        ? 999
        : 9999

/** What a default build is for: what it does, then where the character stands. */
export const PRESET_TAGS = ["damage", "support", "on-field", "off-field"]
export type Preset = {
  id: string
  /** The set worn as four pieces. Not looked at with `sets`, where it may name no set. */
  set: string
  /** The sets to pick from and how they are worn, as a build's; both are there or neither. */
  sets?: string[]
  pieces?: number
  /** Of PRESET_TAGS; none where the data does not say. */
  tags?: string[]
  mains: Record<MainSlot, string[]>
  entry?: string
  erFloor?: number
  /** Where constellations change that, the fewest first. */
  erFloorAt?: { constellation: number; erFloor?: number }[]
  weights: Weights
  role?: string
}
/** The default builds by character key. */
export type Presets = {
  /** The hash of their content. */
  version: string
  updatedAt: string
  byCharacter: Record<string, Preset[]>
}
/** Those this version came with. */
export const BUNDLED_PRESETS: Presets = {
  ...data.gearPresetsSource,
  byCharacter: data.gearPresets,
}
let presets = BUNDLED_PRESETS
let byId = presetsById(presets)

/** The default builds gone by. */
export const currentPresets = () => presets

/** Goes by other default builds. The gear worker has its own copy of these, told with each question. */
export function setPresets(next: Presets) {
  if (next.version === presets.version) return
  presets = next
  byId = presetsById(next)
}

function presetsById({ byCharacter }: Presets) {
  return new Map(
    Object.values(byCharacter).flatMap(list => list.map(preset => [preset.id, preset] as const)),
  )
}

const ELEMENT_DMG = [
  "pyro_dmg_",
  "hydro_dmg_",
  "anemo_dmg_",
  "electro_dmg_",
  "dendro_dmg_",
  "cryo_dmg_",
  "geo_dmg_",
  "physical_dmg_",
]
/** The main stats a slot can have. */
export const MAIN_OPTIONS: Record<MainSlot, readonly string[]> = {
  sands: ["atk_", "hp_", "def_", "eleMas", "enerRech_"],
  goblet: ["atk_", "hp_", "def_", "eleMas", ...ELEMENT_DMG],
  circlet: ["critRate_", "critDMG_", "atk_", "hp_", "def_", "eleMas", "heal_"],
}

/** The ways a character can be geared other than by a build of its own. */
export const CURRENT = "current"
export const ANY = "any"

/** How many tiers characters can be ranked in. */
export const TIER_COUNT = 5

/** How many characters a party has at most. */
export const PARTY_SIZE = 4
/** A party the player saved: who is in it and how each is geared there. */
export type Party = {
  id: string
  /** Empty for a party named by its characters. */
  name: string
  /** One to four character keys, in the order shown. */
  members: string[]
  /** The member whose damage comes first; none to go by the tiers. */
  main?: string
  /** By character key: a build's id, CURRENT or ANY, where that is not how it is geared elsewhere. */
  builds: Record<string, string>
}

export type GearData = {
  /**
   * By character key. A character with no list here has the default builds for it; a list,
   * even an empty one, takes their place.
   */
  builds: Record<string, GearBuild[]>
  /** By character key: a build's id, CURRENT or ANY. A character left out is geared by its first build. */
  picked: Record<string, string>
  /** The player's own weights by character key, 0 to 100 by miao-plugin's stat name. */
  weights: Record<string, Weights>
  /**
   * Character keys by tier, the first tier picking first (gearTiers.ts has the order within
   * one). Characters in none follow, in their usual order.
   */
  tiers: string[][]
  /** The characters whose pieces stay as they are. */
  kept: string[]
  pins: Pins
  parties: Party[]
  marks: Marks
}
export const EMPTY_GEAR: GearData = {
  builds: {},
  picked: {},
  weights: {},
  tiers: [],
  kept: [],
  pins: {},
  parties: [],
  marks: {},
}

/** The default builds for the character, in their order; none for one it has no build for. */
export function presetBuilds(characterKey: string): GearBuild[] {
  return presetsOf(characterKey).map(preset => {
    const { id, mains } = preset
    return { id, name: "", ...wearOf(preset), mains }
  })
}

type Wear = Pick<GearBuild, "sets" | "pieces">

/** How a build's sets are worn, by their number where it does not say. */
export const piecesOf = ({ sets, pieces }: Wear): 4 | 2 =>
  pieces ?? (new Set(sets).size > 1 ? 2 : 4)

/** A default build's sets and how they are worn. */
const wearOf = ({ set, sets, pieces }: Preset): Required<Wear> =>
  sets ? { sets, pieces: pieces === 2 ? 2 : 4 } : { sets: [set], pieces: 4 }

const sameWear = (one: Wear, other: Wear) =>
  piecesOf(one) === piecesOf(other) &&
  [...new Set(one.sets)].sort().join() === [...new Set(other.sets)].sort().join()

const presetsOf = (characterKey: string) =>
  Object.hasOwn(presets.byCharacter, characterKey) ? (presets.byCharacter[characterKey] ?? []) : []

/** What tells a default build apart from another of the character's with the same sets. */
export function presetRole(build: Pick<GearBuild, "id" | "sets" | "pieces">): string | undefined {
  const preset = byId.get(build.id)
  return preset && sameWear(build, wearOf(preset)) ? preset.role : undefined
}

/** What a build's pieces are compared by, with the defaults it follows filled in. */
export type GearGoal = {
  /** An entry's title or BY_WEIGHTS; none for miao-plugin's own default. */
  entry?: string
  /** The default build's entry, for when the player's is not there any more. */
  fallback?: string
  /** The ranges the player set: pieces that leave one of them are not picked. */
  limits?: Limits
  /** The default build's least Energy Recharge: come as close to as the pieces allow. */
  erFloor?: number
  /** The constellation that floor is for; none for one that is the same at any. */
  floorFrom?: number
  /** The default build's stat weights, for BY_WEIGHTS. */
  weights?: Weights
  /** Whether the default build is for damage or support; none when it does not say. */
  purpose?: string
}

/**
 * What a build's pieces are compared by. What it leaves out is a default build's that has one of
 * its sets: the one it was made from, else the first that wears its sets as many pieces each, else
 * the first of them; none for a character without one.
 */
export function goalOf(
  { key, constellation }: Pick<Character, "key" | "constellation">,
  build: GearBuild | undefined,
): GearGoal {
  if (!build) return {}
  const alike = presetsOf(key).filter(each =>
    wearOf(each).sets.some(set => build.sets.includes(set)),
  )
  const preset =
    alike.find(each => each.id === build.id) ??
    alike.find(each => wearOf(each).pieces === piecesOf(build)) ??
    alike[0]
  const reached = preset?.erFloorAt?.findLast(each => each.constellation <= constellation)
  const erFloor = defaultFloor(build.limits?.enerRech_, (reached ?? preset)?.erFloor)
  return {
    entry: build.entry ?? preset?.entry,
    fallback: preset?.entry,
    limits: build.limits,
    erFloor,
    floorFrom: erFloor === undefined ? undefined : reached?.constellation,
    weights: preset?.weights,
    purpose: preset?.tags?.find(tag => tag === "damage" || tag === "support"),
  }
}

/** The default's least Energy Recharge, unless the player set one or allows no more than less. */
function defaultFloor({ min, max }: Limit = {}, erFloor: number | undefined) {
  if (min !== undefined || (max !== undefined && erFloor !== undefined && max < erFloor)) return
  return erFloor
}

/** Every range of a goal to show, the default's least Energy Recharge among them. */
export function rangesOf({ limits = {}, erFloor }: Pick<GearGoal, "limits" | "erFloor">): Limits {
  return erFloor === undefined
    ? limits
    : { ...limits, enerRech_: { ...limits.enerRech_, min: erFloor } }
}

/** Whether a range has room for something. */
export const isRange = ({ min, max }: Limit) => !min || max === undefined || min <= max

/** The character's builds: the player's when saved, else the default ones. */
export function buildsOf(gear: GearData, characterKey: string): readonly GearBuild[] {
  return Object.hasOwn(gear.builds, characterKey)
    ? (gear.builds[characterKey] ?? [])
    : presetBuilds(characterKey)
}

/** The player's own weights for the character, if any. */
export function weightsOf(
  gear: Pick<GearData, "weights">,
  characterKey: string,
): Weights | undefined {
  return Object.hasOwn(gear.weights, characterKey) ? gear.weights[characterKey] : undefined
}

/** Sets with how many pieces of each are worn at least: 4, or 2 and 2; none for any pieces. */
export type SetNeed = readonly { key: string; count: number }[]

/** What a build asks of the five pieces. */
export type GearNeed = {
  /** The ways to wear sets, any one of which will do, in the order they are tried. */
  ways: readonly SetNeed[]
  /**
   * The main stats a slot should have; a slot left out, or with none, may have any. A slot with
   * no piece of these takes one of another main stat.
   */
  mains: Partial<Record<SlotKey, readonly string[]>>
}

export const NO_NEED: GearNeed = { ways: [[]], mains: {} }

/**
 * Four pieces of any one of a build's sets, or two pieces each of any two of them: with a single
 * set to pick two pieces from, two of it and any others. By set key, so that the same sets give
 * the same pieces whatever order they were picked in.
 */
export function buildNeed(build: GearBuild): GearNeed {
  const { mains } = build
  const keys = [...new Set(build.sets)].sort()
  if (keys.length === 0) return { ways: [[]], mains }
  if (piecesOf(build) === 4) return { ways: keys.map(key => [{ key, count: 4 }]), mains }
  const two = (key: string) => ({ key, count: 2 })
  const pairs = keys.flatMap((first, at) =>
    keys.slice(at + 1).map(second => [two(first), two(second)]),
  )
  return { ways: pairs.length > 0 ? pairs : [keys.map(two)], mains }
}

/**
 * The goblet worn that a build asks for and its number cannot tell the worth of: DMG of an element
 * not the character's own, which some characters' attacks turn into.
 */
export function unratedGoblet(
  characterKey: string,
  worn: readonly Artifact[],
  build: Pick<GearBuild, "mains"> | undefined,
): Artifact | undefined {
  return worn.find(
    ({ slotKey, mainStatKey: main }) =>
      slotKey === "goblet" &&
      main.endsWith("_dmg_") &&
      main !== "physical_dmg_" &&
      main !== `${elementOf(characterKey)}_dmg_` &&
      build?.mains.goblet.includes(main),
  )
}

/** The set effects the worn pieces give, to be kept: four pieces of a set, or two. */
export function wornNeed(worn: readonly Artifact[]): GearNeed {
  const counts = new Map<string, number>()
  for (const { setKey } of worn) counts.set(setKey, (counts.get(setKey) ?? 0) + 1)
  const sets = [...counts].flatMap(([key, count]) =>
    count >= 2 ? [{ key, count: count >= 4 ? 4 : 2 }] : [],
  )
  return { ways: [sets], mains: {} }
}

/** The way of the need the pieces are worn in: the first whose set effects they all give. */
export function wornWay(worn: readonly Artifact[], need: GearNeed): SetNeed | undefined {
  return need.ways.find(way =>
    way.every(({ key, count }) => worn.filter(artifact => artifact.setKey === key).length >= count),
  )
}

/** Whether the pieces give every set effect one way of the need asks for. */
export const wearsSets = (worn: readonly Artifact[], need: GearNeed) =>
  wornWay(worn, need) !== undefined

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const strings = (value: unknown) =>
  Array.isArray(value) ? value.filter(item => typeof item === "string") : []
/** By character key: a build's id, CURRENT or ANY. */
function parsePicked(saved: unknown) {
  const picked: Record<string, string> = {}
  for (const [key, value] of Object.entries(isRecord(saved) ? saved : {})) {
    if (typeof value === "string") picked[key] = value
  }
  return picked
}

function parseParties(saved: unknown): Party[] {
  const ids = new Set<string>()
  return (Array.isArray(saved) ? saved : []).flatMap((item): Party[] => {
    if (!isRecord(item) || typeof item.id !== "string" || ids.has(item.id)) return []
    // A character is in a party once, and so is the Traveler, whatever the element.
    const members = strings(item.members)
      .filter(
        (key, at, all) => all.findIndex(other => wielderKey(other) === wielderKey(key)) === at,
      )
      .slice(0, PARTY_SIZE)
    if (members.length === 0) return []
    ids.add(item.id)
    return [
      {
        id: item.id,
        name: typeof item.name === "string" ? item.name : "",
        members,
        ...(typeof item.main === "string" && members.includes(item.main) && { main: item.main }),
        builds: parsePicked(item.builds),
      },
    ]
  })
}

function parseLimits(saved: Record<string, unknown>): Limits {
  const limits: Limits = {}
  for (const stat of LIMIT_STATS) {
    const limit = saved[stat]
    if (!isRecord(limit)) continue
    const fits = (value: unknown): value is number =>
      typeof value === "number" && value > 0 && value <= limitTop(stat)
    const { min, max } = limit
    const own = { ...((min === null || fits(min)) && { min }), ...(fits(max) && { max }) }
    if (isRange(own)) limits[stat] = own
  }
  return limits
}

/**
 * A saved build's sets and how they are worn. One saved before sets could be many has up to two
 * and does not say: a single set is worn as four pieces, two as two and two.
 */
function parseWear({ sets: saved, pieces }: Record<string, unknown>): Wear {
  const said = pieces === 4 || pieces === 2 ? pieces : undefined
  const sets = [...new Set(said ? strings(saved) : strings(saved).slice(0, 2))]
  return sets.length === 0 ? { sets } : { sets, pieces: said ?? piecesOf({ sets }) }
}

/** The saved builds; anything malformed is dropped rather than failing the rest. */
export function parseGear(saved: unknown): GearData {
  if (!isRecord(saved)) return EMPTY_GEAR
  const builds: Record<string, GearBuild[]> = {}
  for (const [key, list] of Object.entries(isRecord(saved.builds) ? saved.builds : {})) {
    if (!Array.isArray(list)) continue
    builds[key] = list.flatMap(item => {
      if (!isRecord(item) || typeof item.id !== "string") return []
      const mains = isRecord(item.mains) ? item.mains : {}
      return [
        {
          id: item.id,
          name: typeof item.name === "string" ? item.name : "",
          ...parseWear(item),
          mains: {
            sands: strings(mains.sands),
            goblet: strings(mains.goblet),
            circlet: strings(mains.circlet),
          },
          ...(typeof item.entry === "string" && item.entry !== "" && { entry: item.entry }),
          ...(isRecord(item.limits) && { limits: parseLimits(item.limits) }),
        },
      ]
    })
  }
  const weights: Record<string, Weights> = {}
  for (const [key, value] of Object.entries(isRecord(saved.weights) ? saved.weights : {})) {
    if (!isRecord(value)) continue
    const own: Weights = {}
    for (const stat of WEIGHTED) {
      const weight = value[stat]
      if (typeof weight === "number" && weight > 0) own[stat] = Math.min(Math.round(weight), 100)
    }
    weights[key] = own
  }
  // A character is in one tier: the first it is found in.
  const ranked = new Set<string>()
  const tiers = (Array.isArray(saved.tiers) ? saved.tiers : []).slice(0, TIER_COUNT).map(tier =>
    strings(tier).filter(key => {
      if (ranked.has(key)) return false
      ranked.add(key)
      return true
    }),
  )
  return {
    builds,
    picked: parsePicked(saved.picked),
    weights,
    tiers,
    kept: strings(saved.kept),
    pins: parsePins(saved.pins),
    parties: parseParties(saved.parties),
    marks: parseMarks(saved.marks),
  }
}
