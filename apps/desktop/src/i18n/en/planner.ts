// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** The planner page's text. */

import type { Text } from "@/i18n"

const n = (value: number) => value.toLocaleString("en-US")
/** "1 ascension", "3 ascensions". */
const counted = (value: number, one: string, many = `${one}s`) =>
  `${n(value)} ${value === 1 ? one : many}`
/** Indexed Monday to Sunday, as the zh list; also the weekday grid's heads. */
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]
const GROUP_DAYS = ["Mon/Thu", "Tue/Fri", "Wed/Sat"]
const LIST = ", "
const RECIPE_KINDS = { combine: "Craft", convert: "Convert" }
/** `afterRecipes` gets the kinds as labels, joined by `LIST`; it says them as verbs. */
const DOING: Record<string, string> = {
  [RECIPE_KINDS.combine]: "crafting",
  [RECIPE_KINDS.convert]: "converting",
}

export const planner: Text["planner"] = {
  title: "Planner",
  bagAt: (when: string) => `Inventory: ${when}`,
  goals: (goals: number, off: number) =>
    `${counted(goals, "goal")}${off > 0 ? ` (${n(off)} disabled)` : ""}`,
  settings: "Settings",
  settingsLabel: "Planner settings",
  focusLabel: "Recommendation order",
  focus: { important: "By priority", ready: "By materials" },
  focusDetail: [
    "Talents are recommended only once the level reaches its goal.",
    "By priority: only talent ① is recommended, then ② once ① reaches its goal; if materials are short, it waits.",
    "By materials: any talent with enough materials for its next level is recommended, in ①②③ order.",
  ],
  newCharacter: "New character goals",
  newWeapon: "New weapon goals",
  defaultTalents: "Talents (by priority)",
  talentsRaiseLevel:
    "When talents need more ascensions than the level has, the level is raised to match. For example, talent level 9 needs 6 ascensions, so the level is raised to 80★.",
  lowWeaponCap: "1★ and 2★ weapons cap at Lv. 70",
  convertTitle: "Material conversion",
  convert: { gem: "Elemental gems", weekly: "Weekly boss materials" },
  convertLabel: (name: string) => `Convert ${name.charAt(0).toLowerCase()}${name.slice(1)}`,
  convertDetail: {
    gem: "When still short after crafting, spare gems of the same tier from other elements are converted to make up the rest, using Dust of Azoth.",
    weekly:
      "When short, spare materials from the same weekly boss are converted to make up the rest, using Dream Solvent.",
  },
  defaultsHint: "Applies only to goals added from now on; existing goals are unchanged.",
  manage: "Manage",
  views: { cards: "Cards", compact: "Compact" },
  select: {
    start: "Select goals",
    startDetail: "Move, disable or delete several goals",
    bar: "Selected goals",
    goal: (name: string) => `Select ${name}`,
    count: (count: number) => `${n(count)} selected`,
    all: "Select all",
    none: "Clear selection",
    first: "To front",
    last: "To end",
    off: "Disable",
    on: "Enable",
    remove: "Delete",
    removeTitle: (count: number) => `Delete the ${counted(count, "selected goal")}?`,
    removeBody: "This cannot be undone.",
    done: "Done",
  },
  file: {
    export: "Export plan",
    exportDetail: "Save as a file that other accounts can import",
    exported: (goals: number) => `Exported ${counted(goals, "goal")}`,
    exportFailed: "Failed to export the plan",
    reveal: "Show in folder",
    import: "Import plan",
    importDetail: "Bring a Moongazer plan file into the current account",
    importFailed: "Failed to import the plan",
    problems: {
      damaged: "The file is damaged and cannot be read. The current plan is unchanged.",
      notPlan: "This is not a Moongazer plan file.",
      newer: "This file was exported by a newer version of Moongazer. Update Moongazer first.",
    },
    added: "New goals",
    known: "Already in the plan",
    skipped: "Skipped",
    skippedDetail: "Not recognized, or not in this version's data",
    overwrite: "Overwrite goals already in the plan with the file's",
    withSettings: "Import the planner settings too",
    confirm: "Import",
    imported: (added: number, updated: number) =>
      updated > 0
        ? `Imported: ${counted(added, "new goal")}, ${n(updated)} overwritten`
        : `Imported: ${counted(added, "new goal")}`,
  },
  addCharacter: "Add character",
  addWeapon: "Add weapon",
  noAccount: "Import or sync account data first",
  noAccountDetail: "Plans are saved per account, so the account's data must be read first.",
  noUid: "This snapshot has no UID",
  noUidDetail: "Plans are saved per UID; the planner is unavailable when the export has no UID.",
  loadFailed: "Failed to load the plan",
  saveFailed: "Failed to save the plan; recent changes are not saved",
  completed: {
    title: (count: number) => `${n(count)} completed`,
    all: "All goals are completed.",
    remove: "Delete all",
    removeTitle: (count: number) => `Delete the ${counted(count, "completed goal")}?`,
  },
  empty: 'No goals. Click "Add character" or "Add weapon" above.',
  tags: {
    unowned: "Not owned",
    talentLine: (auto: number, skill: number, burst: number) => `Talents ${auto}/${skill}/${burst}`,
    otherElement: "Other element",
    missing: "Not in inventory",
    custom: "Custom",
  },
  otherElementTip:
    "The export only has the Traveler's talents for the current element; other elements' talents count as level 1.",
  off: "Disable",
  offLabel: (name: string) => `Disable ${name}`,
  edit: "Edit goal",
  editLabel: (name: string) => `Edit goal: ${name}`,
  editCustom: "Edit goal and materials",
  editCustomLabel: (name: string) => `Edit goal and materials: ${name}`,
  remove: "Delete goal",
  removeLabel: (name: string) => `Delete goal: ${name}`,
  removeAsk: "Delete this goal? This cannot be undone.",
  removeYes: "Delete",
  cancel: "Cancel",
  expBoost: "Event weapon EXP ×1.5",
  pickMany: "Select multiple",
  onlyUnmaxed: "Below max level only",
  onlyEquipped: "Equipped only",
  withWeapon: "Add the equipped weapon too",
  expBoostTag: "EXP ×1.5",
  expBoostTip:
    "During the event this weapon gains 1.5× EXP: the ores needed are divided by 1.5, and the Mora for leveling drops to match.",
  moraHalved: (name: string) => `Ascension Mora halved by ${name}'s Passive Talent`,
  priorityHint:
    "Inventory materials are allotted in card order, earlier cards first. Drag cards to reorder.",
  dragHint: "Drag to reorder, or use the arrow keys",
  dragLabel: (name: string) => `${name}: drag to reorder, or use the arrow keys`,
  level: "Level",
  talents: { auto: "Attack", skill: "Skill", burst: "Burst" },
  rankLabel: (rank: number) => `Priority ${rank}`,
  rankedName: (name: string, rank: number) => `${name}, priority ${rank}`,
  // The row heads sit in a 32 px column.
  rows: { ascension: "Asc.", talents: "Talent" },
  stageTitle: (from: string, to: string, ascensions: number) =>
    ascensions > 0
      ? `Level ${from} → ${to}, ${counted(ascensions, "ascension")} needed`
      : `Level ${from} → ${to}`,
  talentTitle: (name: string, from: number, to: number) => `${name} ${from} → ${to}`,
  recipeKinds: RECIPE_KINDS,
  times: (count: string) => `×${count}`,
  // One-character badges on a material's icon: crafted up a tier, converted.
  combineMark: "↑",
  convertMark: "⇄",
  convertSpend: (count: string) => `Conversions use ${count}`,
  expEquivalent: {
    character: "Equivalent count of all EXP books combined",
    weapon: "Equivalent count of all Enhancement Ores combined",
  },
  inBag: (bag: string) => `${bag} in inventory`,
  sharedBag: (bag: string, taken: string) =>
    `${bag} in inventory, ${taken} allotted to earlier goals`,
  /** `by` is what made it up, as "Craft" or "Craft, Convert"; no `left` once it is enough. */
  afterRecipes: (by: string, left?: string) => {
    const doing = by
      .split(LIST)
      .map(kind => DOING[kind] ?? kind.toLowerCase())
      .join(" and ")
    return left === undefined ? `Enough after ${doing}` : `${left} more needed after ${doing}`
  },
  besideName: (amount: string) => ` (${amount})`,
  short: (count: string) => `−${count}`,
  neededBy: "Needed by",
  droppedBy: "Dropped by",
  moreFaces: (count: number) => `+${n(count)}`,
  moraExp: "Mora & EXP",
  specialties: "Local Specialties",
  worldBoss: "World boss materials",
  weeklyBoss: "Weekly boss materials",
  status: {
    off: "Disabled",
    done: "Goal reached",
    complete: "Materials ready",
    ascend: "Ready to ascend",
    level: "Ready to level",
    talent: "Ready to level talents",
    short: (kinds: number) => `${counted(kinds, "material")} short`,
  },
  compactStatus: {
    off: "Disabled",
    done: "Reached",
    complete: "Ready",
    ascend: "Can ascend",
    level: "Can level",
    talent: "Talents ready",
    short: (kinds: number) => `${n(kinds)} short`,
  },
  openToday: (what: string) => `${what} available today`,
  openOn: (what: string, group: number) => `${what}: ${GROUP_DAYS[group] ?? ""}`,
  books: "Talent books",
  daysUnknown: (what: string) => `${what}: days unknown`,
  unknownKinds: (kinds: number) => `${n(kinds)} unknown`,
  weaponMaterials: "Weapon materials",
  allOpen: "All talent and weapon Domains are open",
  abundance: "Overflowing Abundance",
  until: (time: string) => `until ${time}`,
  abundanceUntil: (time: string) =>
    `Overflowing Abundance: all talent and weapon Domains are open until ${time}`,
  today: (weekday: number) => `Today · ${WEEKDAY_NAMES[weekday] ?? ""}`,
  weekdays: WEEKDAYS,
  todayHint: "Short materials from Domains open today",
  todayNone: "No short materials from Domains open today",
  sunday: "All Domains are open on Sunday",
  resin: {
    title: "Resin estimate includes",
    domain: "Domains (talent books, weapon ascension materials)",
    countLabel: (name: string) => `Include ${name} in the resin estimate`,
    countHint:
      "Only items that are turned on count toward resin and days, and the Mora they drop is deducted from the Mora needed.",
    about: "~",
    unit: "resin",
    days: (days: number, weeks?: number) =>
      days === 0
        ? "Current resin is enough"
        : weeks === undefined
          ? `~${counted(days, "day")}`
          : `~${counted(days, "day")} (weekly bosses: ${counted(weeks, "week")})`,
    shortDays: (days: number) => counted(days, "day"),
    runs: (runs: number) => `~${counted(runs, "run")}`,
    cardNote: "Before current resin and Condensed Resin",
    how: {
      drops: (worldLevel?: number) =>
        worldLevel === undefined
          ? "[warn]The World Level was not read[/], so this is estimated from average drops at 9; actual amounts vary."
          : `Estimated from average drops at World Level ${worldLevel}, so actual amounts vary.`,
      days: "Days count 180 resin a day, after current resin and Condensed Resin, and one claim a week per weekly boss.",
      weekly: (drops: number) => [
        `A weekly boss drops about ${n(drops)} materials a claim across 3 kinds, so the one still needed gets about **[warn]${n(drops)} ÷ 3 ≈ ${n(Math.round((drops / 3) * 10) / 10)}[/]**. That is why it takes many weeks.`,
        `With **weekly boss material conversion** on, the 3 kinds convert into each other, so all ${n(drops)} count.`,
      ],
      excluded:
        "Not included: Local Specialties, enemy drops, weapon EXP, elemental gems, Crowns of Insight and unknown materials.",
      ignored: "Not considered: Domain opening days, double-drop events.",
      cards: "Each card is estimated on its own, so the cards may not add up to the total.",
      skipped: (names: string) => `Turned off in the planner settings: ${names}.`,
      items: (names: string, days: string) => `Not included: ${names}, worth about ${days} days.`,
    },
  },
  listSeparator: LIST,
  clauseSeparator: " · ",
  summary: "Summary",
  onlyShort: "Short only",
  summaryEmpty: "Materials ready",
  editLevel: "Level",
  editTalents: "Talents",
  editOrder: "Priority",
  editOrderHint: "Drag to reorder",
  resetOrder: "Reset",
  talentNeeds: (phase: number) => `Needs ${counted(phase, "ascension")}`,
  keep: "Keep current level",
  add: "Add",
  done: "Done",
  addTitle: { character: "Add character", weapon: "Add weapon" },
  addCustom: { character: "Custom character", weapon: "Custom weapon" },
  customName: { character: "New character", weapon: "New weapon" },
  replace: { character: "Replace with in-game character", weapon: "Replace with in-game weapon" },
  name: "Name",
  rarity: "Rarity",
  weaponType: "Weapon type",
  slots: {
    common: "Common material",
    specialty: "Local Specialty",
    boss: "Boss material",
    gem: "Elemental gem",
    book: "Talent book",
    weekly: "Weekly boss material",
  },
  weaponSlots: {
    weapon: "Weapon Ascension Material",
    elite: "Elite enemy drop",
    common: "Common enemy drop",
  },
  unknown: "Unknown",
  unknownSlot: (slot: string) => `${slot} (unknown)`,
  search: "Search by name",
  filters: {
    element: "Filter by element",
    rarity: "Filter by rarity",
    weapon: "Filter by weapon type",
  },
  all: "All",
  owned: "Owned",
  unowned: "Not owned",
  wielder: (name: string) => `Equipped by ${name}`,
  unequipped: "Unequipped",
  noMatch: "No matches",
  close: "Close",
}
