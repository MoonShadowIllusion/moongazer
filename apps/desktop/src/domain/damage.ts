// SPDX-License-Identifier: MIT
// Copyright (c) 2023 Yoimiya
// Changes copyright (c) 2026 Capybara_sea
// Modified from models/dmg/DmgAttr.js, models/dmg/DmgBuffs.js, models/dmg/DmgCalc.js and
// models/ProfileDmg.js of
// https://github.com/yoimiya-kokomi/miao-plugin at e7fa3fef6d102775e63d7824dfdaf0fef70ebe91.
// See THIRD_PARTY_NOTICES.md.

/**
 * What a character's hits, heals and shields come to in battle, by miao-plugin's entries: each
 * works one number out from the panel, the talents, and what the character, its weapon and its
 * sets add in battle. The enemy is level 103 with 10% RES, as miao-plugin has it. The entries are
 * code generated into damageRules.ts; only the gear worker loads them.
 */

import * as rules from "@/generated/damageRules"
import { talentLevels } from "./builds"
import {
  BY_TITLE,
  byLevel,
  isReaction,
  type Params,
  REACTION_BASE,
  REACTIONS,
  type ReactionKey,
  SHIELD_BASE,
} from "./damageReactions"
import { builds as data } from "./gameBuilds"
import type { LimitStat } from "./gear"
import type { Character, Weapon } from "./good"

const BASE = ["hp", "atk", "def"] as const
type BaseKey = (typeof BASE)[number]
/** The panel the entries work from: percentages as on the panel, 46.6 for 46.6%. */
export type Panel = Record<BaseKey, { base: number; total: number; percent: number }> & {
  mastery: number
  recharge: number
  critRate: number
  critDamage: number
  heal: number
  /** DMG Bonus of the character's own element. */
  dmg: number
  physical: number
}

/** A stat in battle; as a number it is the total, as the entries often use it. */
class Item {
  base: number
  plus: number
  pct = 0
  inc: number
  constructor(base = 0, plus = 0, inc = 0) {
    this.base = base
    this.plus = plus
    this.inc = inc
  }
  valueOf() {
    return this.base + this.plus + (this.base * this.pct) / 100
  }
}
const TALENTS = ["a", "a2", "a3", "e", "q", "nightsoul", "stellar"] as const
type TalentKey = (typeof TALENTS)[number]
const TALENT_STATS = ["pct", "multi", "plus", "dmg", "cpct", "cdmg", "def", "ignore"] as const
type TalentStats = Record<(typeof TALENT_STATS)[number], number>
const ITEMS = [
  "mastery",
  "recharge",
  "cpct",
  "cdmg",
  "heal",
  "dmg",
  "phy",
  "coloringDmg",
  "shield",
] as const

/** Stats of the whole battle that are plain sums. */
const SUMS = ["elevated", "kx", "fykx", "fyplus", "fypct", "multi"] as const
type SumKey = (typeof SUMS)[number]

/** What the rule files call `attr`. */
type Attr = Record<BaseKey | (typeof ITEMS)[number], Item> &
  Record<TalentKey, TalentStats> &
  Record<SumKey | ReactionKey, number> & {
    enemy: { def: number; ignore: number }
    characterName: string
  }

const num = (value: unknown) => (value === undefined || value === null ? 0 : Number(value) || 0)
/** What the rule files call `calc`. */
const calc = (item: unknown) =>
  item instanceof Item ? item.valueOf() : typeof item === "number" ? item : 0

type Context = Record<string, unknown> & { attr: Attr; params: Params }
type Raw = Record<string, unknown>
type Apply = (attr: Attr, value: number, panel: Panel) => void
/** One bonus in battle: when it applies, and what it adds, worked out from what is there so far. */
type Buff = {
  check?: (context: Context) => unknown
  adds: readonly { apply: Apply; value: unknown }[]
}

const isObject = (value: unknown): value is Raw => typeof value === "object" && value !== null
const asFunction = (value: unknown) =>
  typeof value === "function" ? (value as (...args: unknown[]) => unknown) : undefined
/** A setting of a rule file: a value, or a function of the character and its weapon. */
const settled = (value: unknown, meta: Raw) => asFunction(value)?.(meta) ?? value

const TALENT_KEY = /^(a|a2|a3|e|q|nightsoul|stellar)(Def|Ignore|Dmg|Plus|Pct|Cpct|Cdmg|Multi)$/
const ITEM_KEY = /^(mastery|cpct|cdmg|heal|recharge|dmg|phy|coloringDmg|shield)(Plus|Pct|Inc)?$/
const BASE_KEY = /^(hp|def|atk)(Base|Plus|Pct|Inc)?$/

/** How a bonus's key is added; none for one only miao-plugin's own page shows. */
function applier(key: string): Apply | undefined {
  const talent = TALENT_KEY.exec(key)
  if (talent) {
    const of = talent[1] as TalentKey
    const stat = talent[2]?.toLowerCase() as keyof TalentStats
    return (attr, value) => {
      attr[of][stat] += value
    }
  }
  const item = ITEM_KEY.exec(key)
  if (item) {
    const of = item[1] as (typeof ITEMS)[number]
    const field = (item[2]?.toLowerCase() ?? "plus") as "plus" | "pct" | "inc"
    return (attr, value) => {
      attr[of][field] += value
    }
  }
  const base = BASE_KEY.exec(key)
  if (base) {
    const of = base[1] as BaseKey
    const field = (base[2]?.toLowerCase() ?? "plus") as "base" | "plus" | "pct" | "inc"
    if (field !== "base") {
      return (attr, value) => {
        attr[of][field] += value
      }
    }
    // The panel's percentages count for what is added to the base, too.
    return (attr, value, panel) => {
      attr[of].base += value
      attr[of].plus += (value * panel[of].percent) / 100
    }
  }
  if (key === "enemyDef") {
    return (attr, value) => {
      attr.enemy.def += value
    }
  }
  if (key === "ignore" || key === "enemyIgnore") {
    return (attr, value) => {
      attr.enemy.ignore += value
    }
  }
  if (isReaction(key) || (SUMS as readonly string[]).includes(key)) {
    const of = key as SumKey | ReactionKey
    return (attr, value) => {
      attr[of] += value
    }
  }
  return undefined
}

/** What a weapon's file is given: a value for each refinement, even steps from the first. */
const steps = (start: number, step = start / 4) =>
  Array.from({ length: 5 }, (_, refine) => start + step * refine)
const staticSteps = (key: string, start: number, step?: number) => ({
  isStatic: true,
  refine: { [key]: steps(start, step) },
})
/** The panel's stats by what the rule files call them; it shows no Shield Strength, nor DMG of all kinds. */
const ON_PANEL: Record<string, string> = {
  hpPct: "hp_",
  atkPct: "atk_",
  defPct: "def_",
  cpct: "critRate_",
  cdmg: "critDMG_",
  mastery: "eleMas",
  recharge: "enerRech_",
  heal: "heal_",
}
const panelBonuses: Record<string, Record<string, unknown>> = data.weaponBonuses

const weaponRules: Raw = Object.assign(
  {},
  ...rules.weapons.map(file => asFunction(file)?.(steps, staticSteps)),
)
const setRules = isObject(rules.artifactSets) ? rules.artifactSets : {}

/** The set's bonuses in battle for 2 or 4 pieces. */
function setBuffs(setKey: string, count: number): unknown[] {
  const name = rules.setNames[setKey]
  if (name === undefined) return []
  const entry = setRules[name]
  return [2, 4].flatMap(need => {
    const buffs = (isObject(entry) && entry[need]) || setRules[`${name}${need}`]
    // What a set always gives is on the panel, but for Shield Strength.
    return count >= need ? [buffs].flat().map(buff => always(buff, key => key === "shield")) : []
  })
}

/** A bonus that always applies, with only what `counts`: the rest is on the panel already. */
function always(buff: unknown, counts: (key: string) => boolean): unknown {
  if (!isObject(buff) || !buff.isStatic || !isObject(buff.data)) return buff
  const added = Object.entries(buff.data).filter(([key]) => counts(key))
  return { ...buff, isStatic: added.length === 0, data: Object.fromEntries(added) }
}

function weaponBuffs(weaponKey: string, refine: number): unknown[] {
  const shown = Object.hasOwn(panelBonuses, weaponKey) ? panelBonuses[weaponKey] : undefined
  const missing = (key: string) => shown?.[ON_PANEL[key] ?? ""] === undefined
  return [weaponRules[rules.weaponNames[weaponKey] ?? ""]].flat().map(each => {
    const buff = settled(each, {})
    if (!isObject(buff) || !isObject(buff.refine)) return always(buff, missing)
    const values = Object.entries(buff.refine).map(([key, list]) => [
      key,
      num(Array.isArray(list) ? list[refine] : 0) * (num(buff.buffCount) || 1),
    ])
    const data = { ...(isObject(buff.data) ? buff.data : {}), ...Object.fromEntries(values) }
    return always({ ...buff, data }, missing)
  })
}

/** What kind of number an entry gives, for naming its change. */
export type EntryKind = "damage" | "heal" | "shield" | "other"
export type Outcome = {
  value: number
  kind: EntryKind
  /** What the entry is called the way it was worked out. */
  title: string
  /** The CRIT Rate of its hits in battle, before the cap at 100; none for what cannot crit. */
  critRate?: number
  /**
   * The stats its number is worked out with, once the character, its weapon and its sets have
   * added theirs. CRIT and DMG Bonus are those of its hits, with what counts for these alone.
   */
  fought?: () => Record<LimitStat, number>
}
/** One way an entry can be worked out. */
type Way = { title: unknown; run: (...args: unknown[]) => unknown; raw: Raw }
/**
 * An entry of miao-plugin's, ready to be worked out: the first of its ways that applies. A few
 * have a second, for another constellation or a panel with more Physical DMG.
 */
export type Entry = { title: string; ways: readonly Way[] }

/** A title without what changes with the constellation or the weapon: numbers, two in formal Chinese. */
const loose = (title: string) => title.replace(/[\d\u53c4\u8086]+/g, "#")

/**
 * The entry of this title. Some are called otherwise from a constellation on or with another
 * weapon, by a number in the title or by words before or after it: then the one it has become.
 */
export function entryNamed(entries: readonly Entry[], title: string): Entry | undefined {
  const wanted = loose(title)
  return (
    entries.find(entry => entry.title === title) ??
    entries.find(entry => loose(entry.title) === wanted) ??
    entries.find(entry => loose(entry.title).includes(wanted))
  )
}

export type Battle = {
  /** The entries the character can be geared by, by their titles. */
  entries: readonly Entry[]
  /** miao-plugin's default among them; the first when it has none that can be used. */
  usual: Entry | undefined
  /** The entry's number with this panel; NaN for one that does not apply to it. */
  outcome: (entry: Entry, panel: Panel) => Outcome
  /** The CRIT Rate in battle that no entry is asked for, as on the panel with every bonus. */
  critRate: (panel: Panel) => number
}

const CHINESE: Record<string, string> = {
  pyro: "\u706b",
  hydro: "\u6c34",
  anemo: "\u98ce",
  electro: "\u96f7",
  dendro: "\u8349",
  cryo: "\u51b0",
  geo: "\u5ca9",
}
const WEAPON_TYPES: Record<string, string> = {
  sword: "\u5355\u624b\u5251",
  claymore: "\u53cc\u624b\u5251",
  polearm: "\u957f\u67c4\u6b66\u5668",
  bow: "\u5f13",
  catalyst: "\u6cd5\u5668",
}
const ENEMY_LEVEL = 103

const MELT = /\u878d\u5316/
/**
 * The CRIT Rate against frozen enemies that Ganyu's file leaves out: it names Melt for every entry,
 * which keeps Blizzard Strayer's from all of them, and has no Cryo Resonance. For the entries that
 * are not of Melt, the resonance's 15% and the set's other 20% while frozen are added here.
 */
const frozenCrit = (sets: readonly (readonly [setKey: string, count: number])[]) => ({
  check: ({ frozen }: Context) => frozen,
  data: { cpct: sets.some(([key, count]) => key === "BlizzardStrayer" && count >= 4) ? 35 : 15 },
})

/**
 * A character ready to have its entries worked out: with its level, constellation and talents,
 * its weapon, and these sets worn. None for one miao-plugin has no entries for.
 */
export function battleOf(
  character: Character,
  weapon: Weapon | undefined,
  sets: Iterable<readonly [setKey: string, count: number]>,
): Battle | undefined {
  const rule = Object.hasOwn(rules.characters, character.key)
    ? rules.characters[character.key]
    : undefined
  if (!isObject(rule) || !Array.isArray(rule.details)) return undefined
  const levels = talentLevels(character)
  const tables = isObject(rule.talents) ? rule.talents : {}
  const talent = Object.fromEntries(
    (
      [
        ["a", levels.auto],
        ["e", levels.skill],
        ["q", levels.burst],
      ] as const
    ).map(([key, level]) => [
      key,
      Object.fromEntries(
        Object.entries(isObject(tables[key]) ? tables[key] : {}).map(([name, values]) => [
          name,
          Array.isArray(values) ? values[Math.max(level.total, 1) - 1] : undefined,
        ]),
      ),
    ]),
  )
  const refine = Math.min(Math.max(weapon?.refinement ?? 1, 1), 5) - 1
  const element = CHINESE[String(rule.element)] ?? ""
  const { level, constellation: cons } = character
  const meta: Raw = {
    characterName: rule.name,
    level,
    cons,
    talent,
    trees: {},
    weapon: { name: rules.weaponNames[weapon?.key ?? ""] ?? "", affix: refine + 1 },
    refine,
    weaponTypeName: WEAPON_TYPES[String(rule.weaponType)] ?? "",
    element,
    calc,
  }
  const worn = [...sets]
  const freezes = character.key === "Ganyu"
  const raw = [
    ...[settled(rule.buffs, meta)].flat(),
    ...weaponBuffs(weapon?.key ?? "", refine),
    ...worn.flatMap(([key, count]) => setBuffs(key, count)),
    ...(freezes ? [frozenCrit(worn)] : []),
  ]
  // A name alone is the reaction the character is played with, which a set asks about.
  meta.mastery = raw.find(buff => typeof buff === "string")
  const buffs = raw
    .filter(buff => isObject(buff))
    .filter(
      buff =>
        !buff.isStatic &&
        isObject(buff.data) &&
        (buff.cons === undefined || cons >= num(buff.cons)) &&
        (buff.maxCons === undefined || cons <= num(buff.maxCons)),
    )
    // What feeds other bonuses comes first; a stable sort keeps the files' order otherwise.
    .sort((a, b) => num(a.sort ?? 1) - num(b.sort ?? 1))
    .map(
      (buff): Buff => ({
        check: asFunction(buff.check),
        adds: Object.entries(buff.data as Raw).flatMap(([key, value]) => {
          const apply = applier(key)
          return apply ? [{ apply, value }] : []
        }),
      }),
    )
  const defaults = settled(rule.defParams, meta)
  const params = isObject(defaults) ? defaults : {}

  const contextOf = (panel: Panel, own: Params, currentTalent: string, frozen = false): Context => {
    const attr = attrOf(panel, String(rule.name))
    const context: Context = { ...meta, attr, params: own, currentTalent, frozen }
    if (frozen) context.mastery = undefined
    for (const { check, adds } of buffs) {
      if (check && !check(context)) continue
      for (const { apply, value } of adds) {
        apply(attr, num(typeof value === "function" ? value(context) : value), panel)
      }
    }
    return context
  }
  const work = ({ title, run, raw }: Way, panel: Panel): Outcome | undefined => {
    const extra = settled(raw.params, meta)
    const own = isObject(extra) ? { ...params, ...extra } : params
    const frozen = freezes && !MELT.test(String(raw.title))
    const context = contextOf(panel, own, String(raw.talent ?? ""), frozen)
    const check = asFunction(raw.check)
    if (check && !check(context)) return undefined
    const { hit, seen, fought } = hitter(context.attr, panel, level, element)
    const result = run(context, hit)
    if (!isObject(result) || typeof result.avg !== "number") return undefined
    return { value: result.avg, title: String(settled(title, context)), ...seen, fought }
  }
  const outcome = (entry: Entry, panel: Panel): Outcome => {
    for (const way of entry.ways) {
      // A file that keeps a number of one entry for a later one needs those before it worked out.
      if (rule.stateful)
        for (const before of ways.slice(0, ways.indexOf(way))) before && work(before, panel)
      const found = work(way, panel)
      if (found) return found
    }
    return { value: Number.NaN, title: entry.title, kind: "other" }
  }

  // Worked out with an empty panel only to see which entries there are and what they are called.
  const bare = contextOf(EMPTY, params, "")
  const ways = rule.details.map((detail): Way | undefined => {
    const raw = asFunction(detail)?.(bare) ?? detail
    if (!isObject(raw) || raw.isStatic || cons < num(raw.cons)) return undefined
    const run = asFunction(raw.dmg)
    return run && { title: raw.title, run, raw }
  })
  const details = ways.map((way): Entry | undefined => {
    if (!way) return undefined
    const others = ways.filter(
      other => other && other !== way && way.raw.dmgKey && other.raw.dmgKey === way.raw.dmgKey,
    )
    const entry = { title: "", ways: [way, ...others].filter(each => each !== undefined) }
    const { value, title } = outcome(entry, EMPTY)
    return Number.isNaN(value) ? undefined : { ...entry, title }
  })
  const entries = details.filter(entry => entry !== undefined)
  const key = settled(rule.defDmgKey, meta)
  const at = key
    ? rule.details.findIndex(detail => isObject(detail) && detail.dmgKey === key)
    : num(settled(rule.defDmgIdx, meta))
  return {
    entries: entries.filter(({ title }, i) => entries.findIndex(e => e.title === title) === i),
    usual: details[Math.max(at, 0)] ?? entries[0],
    outcome,
    critRate: panel => contextOf(panel, params, "").attr.cpct.valueOf(),
  }
}

const NOTHING = { base: 1, total: 1, percent: 0 }
const EMPTY: Panel = {
  hp: NOTHING,
  atk: NOTHING,
  def: NOTHING,
  mastery: 0,
  recharge: 100,
  critRate: 5,
  critDamage: 50,
  heal: 0,
  dmg: 0,
  physical: 0,
}

function attrOf(panel: Panel, characterName: string): Attr {
  const stats = (): TalentStats => ({
    pct: 0,
    multi: 0,
    plus: 0,
    dmg: 0,
    cpct: 0,
    cdmg: 0,
    def: 0,
    ignore: 0,
  })
  const base = (key: BaseKey) => new Item(panel[key].base, panel[key].total - panel[key].base)
  return {
    hp: base("hp"),
    atk: base("atk"),
    def: base("def"),
    mastery: new Item(panel.mastery),
    recharge: new Item(panel.recharge),
    cpct: new Item(panel.critRate),
    cdmg: new Item(panel.critDamage),
    heal: new Item(panel.heal),
    dmg: new Item(panel.dmg),
    phy: new Item(panel.physical),
    coloringDmg: new Item(),
    shield: new Item(100, 0, 100),
    a: stats(),
    a2: stats(),
    a3: stats(),
    e: stats(),
    q: stats(),
    nightsoul: stats(),
    stellar: stats(),
    elevated: 0,
    kx: 0,
    fykx: 0,
    fyplus: 0,
    fypct: 0,
    multi: 0,
    vaporize: 0,
    melt: 0,
    crystallize: 0,
    burning: 0,
    superConduct: 0,
    swirl: 0,
    electroCharged: 0,
    shatter: 0,
    overloaded: 0,
    bloom: 0,
    burgeon: 0,
    hyperBloom: 0,
    aggravate: 0,
    spread: 0,
    lunarBloom: 0,
    lunarCharged: 0,
    lunarCrystallize: 0,
    stellarConduct: 0,
    stellarSwirl: 0,
    stellarVortex: 0,
    enemy: { def: 0, ignore: 0 },
    characterName,
  }
}

type Dynamic = {
  dynamicDmg?: number
  dynamicPhy?: number
  dynamicCpct?: number
  dynamicCdmg?: number
}

/**
 * The functions an entry works its number out with, and what it used of them. A hit's `dmg`,
 * miao-plugin's for one that crits, is its average as well: one entry adds it to averages.
 */
function hitter(attr: Attr, panel: Panel, level: number, element: string) {
  const seen: { kind: EntryKind; critRate?: number } = { kind: "other" }
  const used: { critDamage?: number; dmg?: number; physical?: number } = {}
  const most = (known: number | undefined, value: number) => Math.max(known ?? value, value)
  const both = (avg: number) => ({ avg, dmg: avg })
  const strike = (
    percent: number,
    talent: string | false,
    named: string | false,
    flat: number,
    basic: boolean,
    dynamic: Dynamic | false,
    params: Params | false,
  ) => {
    let ele = named ? (BY_TITLE.get(named) ?? named) : ""
    const { dynamicDmg = 0, dynamicPhy = 0, dynamicCpct = 0, dynamicCdmg = 0 } = dynamic || {}
    let bonus = 1 + (attr.dmg.base + attr.dmg.plus + dynamicDmg) / 100
    if (ele === "phy") bonus = 1 + (attr.phy.base + attr.phy.plus + dynamicPhy) / 100
    const scene = ele.split(",").includes("scene")
    // Hits of another element: the panel's bonus for the character's own does not count.
    if (ele === "coloringDmg" || scene) {
      if (panel.dmg > 0) bonus = Math.max(bonus - panel.dmg / 100, 1)
    }
    if (ele === "coloringDmg") bonus += (attr.coloringDmg.base + attr.coloringDmg.plus) / 100
    if (scene && ele !== "scene") ele = ele.replace(/(,)?scene(,)?/g, "")
    let critRate = attr.cpct.base + attr.cpct.plus + dynamicCpct
    let critDamage = attr.cdmg.base + attr.cdmg.plus + dynamicCdmg
    let { def, ignore } = attr.enemy
    let multi = attr.multi
    let plus = 0
    let rate = percent
    for (const each of talent ? talent.split(",") : []) {
      const stats = TALENTS.includes(each as TalentKey) ? attr[each as TalentKey] : undefined
      if (!stats) continue
      rate += stats.pct
      bonus += stats.dmg / 100
      critRate += stats.cpct
      critDamage += stats.cdmg
      def += stats.def
      ignore += stats.ignore
      multi += stats.multi
      plus += stats.plus
    }
    const share = (bonus - 1) * 100
    if (ele === "phy") used.physical = most(used.physical, share)
    else used.dmg = most(used.dmg, share)
    const resisted = resistance(
      10 - (ele === "swirl" ? attr.fykx : ele === "coloringDmg" ? attr.kx + attr.fykx : attr.kx),
    )
    const defense =
      (level + 100) / (level + 100 + (ENEMY_LEVEL + 100) * (1 - def / 100) * (1 - ignore / 100))
    const reaction = isReaction(ele) ? REACTIONS[ele] : undefined
    let boost = 1
    let base = 1
    if (reaction && isReaction(ele)) {
      const [factor, half] = reaction.mastery
      const mastery = attr.mastery.valueOf()
      boost = 1 + attr[ele] / 100 + (factor * mastery) / (mastery + half)
      base = reaction.base({ element, talent: talent || "", params: params || {} })
    }
    const scaled = basic ? flat : (attr.atk.valueOf() * rate) / 100
    const dealt = scaled * (1 + multi / 100) + plus
    const crit = () => {
      seen.critRate = Math.max(seen.critRate ?? 0, critRate)
      used.critDamage = most(used.critDamage, critDamage)
      return 1 + (Math.max(0, Math.min(critRate, 100)) / 100) * (critDamage / 100)
    }
    if (ele !== "crystallize") seen.kind = "damage"
    switch (ele) {
      case "vaporize":
      case "melt":
        return both(dealt * bonus * crit() * defense * resisted * boost * base)
      case "burning":
      case "superConduct":
      case "swirl":
      case "electroCharged":
      case "shatter":
      case "overloaded":
      case "bloom":
      case "burgeon":
      case "hyperBloom": {
        const scaling = byLevel(REACTION_BASE, level) * (1 + attr.fypct / 100)
        return both((scaling * boost * base + attr.fyplus) * resisted)
      }
      case "lunarBloom":
      case "lunarCharged":
      case "lunarCrystallize":
      case "stellarConduct":
      case "stellarSwirl": {
        const scaling = (dealt || byLevel(REACTION_BASE, level)) * (1 + attr.fypct / 100)
        const elevated = 1 + attr.elevated / 100
        return both((scaling * boost * base + attr.fyplus) * elevated * resisted * crit())
      }
      case "crystallize":
        return shield(boost * byLevel(SHIELD_BASE, level))
      case "aggravate":
      case "spread": {
        const added = byLevel(REACTION_BASE, level) * boost * base
        return both((dealt + added) * bonus * crit() * defense * resisted)
      }
      default:
        return both(dealt * bonus * crit() * defense * resisted)
    }
  }
  const heal = (amount: number) => {
    if (seen.kind === "other") seen.kind = "heal"
    return both(amount * (1 + (attr.heal.valueOf() + attr.heal.inc) / 100))
  }
  const shield = (amount: number) => {
    if (seen.kind === "other") seen.kind = "shield"
    return both((((amount * attr.shield.valueOf()) / 100) * attr.shield.inc) / 100)
  }
  const hit = (
    percent = 0,
    talent: string | false = false,
    ele: string | false = false,
    flat = 0,
    mode = "talent",
    dynamic: Dynamic | false = false,
    params: Params | false = false,
  ) => strike(percent, talent, ele, flat, mode === "basic", dynamic, params)
  Object.assign(hit, {
    basic: (
      flat = 0,
      talent: string | false = false,
      ele: string | false = false,
      dynamic: Dynamic | false = false,
      params: Params | false = false,
    ) => strike(0, talent, ele, flat, true, dynamic, params),
    reaction: (ele: string | false = false, params: Params | false = false, talent = "fy") =>
      strike(0, talent, ele, 0, true, false, params),
    dynamic: (
      percent = 0,
      talent: string | false = false,
      dynamic: Dynamic | false = false,
      ele: string | false = false,
      params: Params | false = false,
    ) => strike(percent, talent, ele, 0, false, dynamic, params),
    swirl: () => strike(0, "fy", "swirl", 0, false, false, false),
    heal,
    shield,
  })
  const fought = (): Record<LimitStat, number> => ({
    hp: attr.hp.valueOf(),
    atk: attr.atk.valueOf(),
    def: attr.def.valueOf(),
    eleMas: attr.mastery.valueOf(),
    critRate_: seen.critRate ?? attr.cpct.valueOf(),
    critDMG_: used.critDamage ?? attr.cdmg.valueOf(),
    enerRech_: attr.recharge.valueOf(),
    heal_: attr.heal.valueOf(),
    elemental: used.dmg ?? attr.dmg.valueOf(),
    physical_dmg_: used.physical ?? attr.phy.valueOf(),
  })
  return { hit, seen, fought }
}

/** What is left of a hit against this RES in percent. */
export function resistance(left: number) {
  if (left >= 75) return 1 / (1 + (4 * left) / 100)
  return left >= 0 ? (100 - left) / 100 : 1 - left / 200
}
