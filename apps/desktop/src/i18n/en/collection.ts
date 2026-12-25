// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** The collection pages' text: the overview of them, achievements and anecdotes. */

import type { Text } from "@/i18n"

const n = (value: number) => value.toLocaleString("en-US")
/** "1 day", "3 days"; `many` where adding "s" is wrong. */
const counted = (value: number, one: string, many = `${one}s`) =>
  `${n(value)} ${value === 1 ? one : many}`
const quoted = (name: string) => `"${name}"`
/** What a quest needs of its characters. */
type Need = { any?: boolean; level?: number; friendship?: number }

export const collection: Text["collection"] = {
  title: "Collection",
  back: "Collection",
  percent: (done: number, total: number) => `${total > 0 ? Math.floor((done / total) * 100) : 0}%`,
  achievementsLeft: (primogems: number) => `${n(primogems)} Primogems left to earn`,
  anecdotesLine: (earned: string, total: number, days: string) =>
    `Anecdote Stamps ${earned} / ${n(total)} · ${days}`,
  newer: (count: number) =>
    `${counted(count, "entry", "entries")} from a newer game version. Update Moongazer to show ${count === 1 ? "it" : "them"}.`,
  furnishing: {
    title: "Furnishings",
    tabLabel: "Furnishings",
    tabs: { sets: "Sets", codex: "Archive" },
    line: (learned: number, total: number, primogems: number) =>
      `Sets ${n(learned)} / ${n(total)} · ${n(primogems)} Primogems left to claim from companions`,
    setsNotRead: "Sets: not read",
  },
  spincrystalLine: (placed: string, bag: number) => `Owned: ${placed} · In inventory: ${n(bag)}`,
  cookingLine: (mastered: number, specials: string) =>
    `Proficiency complete: ${n(mastered)} · Special dishes: ${specials}`,
  arcanaLine: (copies: number, spare: number) => `${n(copies)} held · ${n(spare)} tradable`,
  fishingLine: (ready: number) => `${counted(ready, "item")} available to exchange`,
  peek: "Show summary (spoilers)",
  unpeek: "Hide",
  searchGuide: {
    bilibili: title => `Search Bilibili for guides to ${quoted(title)}`,
    youtube: title => `Search YouTube for guides to ${quoted(title)}`,
    miyoushe: title => `Search Miyoushe for guides to ${quoted(title)}`,
    hoyolab: title => `Search HoYoLAB for guides to ${quoted(title)}`,
  },
  searchGuides: (title: string) => `Search for guides to ${quoted(title)}`,
  guideSettings: "Manage shown sites",
  guideMenuHint: "Right-click to show all sites",
  searchKeyword: (title: string) => `Genshin Impact ${title}`,
  searchFailed: "Could not open the browser",
}

export const questPage: Text["questPage"] = {
  shown: (shown: string, total: string) => `Showing ${shown} / ${total}`,
  title: "Quests",
  summary: (total: number) => counted(total, "entry", "entries"),
  kinds: {
    archon: "Archon Quests",
    story: "Story Quests",
    world: "World Quests",
    hangout: "Hangout Events",
  } as Record<string, string>,
  short: { archon: "Archon", story: "Story", world: "World", hangout: "Hangout" } as Record<
    string,
    string
  >,
  progress: (done: number, total: number) => `${n(done)}\u00a0/\u00a0${n(total)}`,
  endings: (claimed: number, total: number) => `Hangout endings ${n(claimed)} / ${n(total)}`,
  notRead: "Quests were not read in this snapshot.",
  kindLabel: "Quest type",
  all: "All",
  other: "Other",
  columns: {
    name: "Name",
    city: "Region",
    progress: "Progress",
    status: "Status",
  },
  status: {
    done: "Completed",
    progress: "In progress",
    todo: "Not completed",
    missed: "Missed",
  } as Record<string, string>,
  statusNotRead: "Not read",
  choice: "Mutually exclusive: completing any one counts",
  notChosen: "Not chosen",
  noMatch: "No matching quests",
  parts: (title: string) => `Quests in ${quoted(title)}`,
  achievements: (done: number, total: number) => `Achievements ${n(done)} / ${n(total)}`,
  achievementCount: (total: number) => counted(total, "achievement"),
  openAchievements: "Click to see them",
  needsTag: (names: string[], { any, level, friendship }: Need) =>
    `Requires ${names.join(any ? " or " : " and ")}${level ? ` Lv. ${level}` : ""}${friendship ? ` (Friendship Lv. ${friendship})` : ""}`,
  needsTip: (names: string[], { any, level, friendship }: Need, missing: boolean) =>
    `Prerequisite: own ${names.join(any ? " or " : " and ")}${level ? ` at Lv. ${level} or higher` : ""}${friendship ? `${level ? " and" : ""} at Friendship Lv. ${friendship} or higher` : ""}${missing ? ", not met" : ""}`,
  wait: {
    sevenDays: "Unlocks weekly",
    weekly: "Unlocks weekly",
    daily: "Unlocks daily",
  } as Record<string, string>,
  waitTip: {
    sevenDays: "Available 7 days after the previous quest",
    weekly: "Available from the weekly reset after the previous quest",
    daily: "Available the day after the previous quest",
  } as Record<string, string>,
  search: "Search quests",
  settingsLabel: "Quest list settings",
  settingsLine: "Quests not listed still count toward the totals.",
  onlyChosen: "Only the chosen quest of a choice",
  onlyChosenHint: "Once one is done, the others are not listed",
  onlyOwned: "Only quests whose characters you have",
  onlyOwnedHint: "Unfinished quests needing a character you lack are not listed",
  peekAll: "Show all summaries",
  peekAllHint: "Unfinished quests show their summaries too, which may spoil them",
}

export const furnishingPage: Text["furnishingPage"] = {
  shown: (shown: string, total: string) => `Showing ${shown} / ${total}`,
  scope: "Only gift sets with companion Primogems",
  views: { sets: "By set", characters: "By character", furnishings: "Furnishings needed" },
  setFilters: { claimable: "Primogems to claim", all: "All", notLearned: "Blueprint not learned" },
  setFilterLabel: "Filter sets",
  companionStatus: { claimable: "To claim", claimed: "Claimed", notOwned: "Not owned" },
  allLearned: "All set blueprints learned",
  viewLabel: "View",
  search: "Search sets",
  noBag:
    "This snapshot has no furnishing counts from the inventory, so completeness and missing furnishings are not shown. Log in to the game with auto sync on to read them.",
  placedNote: "Furnishings placed in the realm cannot be read and count as missing.",
  learned: "Sets learned",
  learnedLine: "Set blueprints learned",
  whole: "Complete in inventory",
  wholeLine: (craftable: number) =>
    `${counted(craftable, "more set")} can be completed by crafting`,
  wholeMissing: "Inventory counts not read",
  primogems: "Primogems left",
  primogemsLine: (claimed: number, total: number) => `Claimed ${n(claimed)} / ${n(total)}`,
  needNote: filter =>
    `${{ all: "All sets are counted.", notLearned: "Only sets with blueprints not learned are counted.", claimable: "Only sets with rewards left to claim are counted." }[filter]} When several sets need the same furnishing, the set that needs the most is counted (it can be taken down after claiming and used for the next set).`,
  indoor: "Indoor",
  outdoor: "Outdoor",
  kinds: (kinds: number, pieces: number) =>
    `${counted(kinds, "type")}, ${counted(pieces, "piece")}`,
  notLearned: "Blueprint not learned",
  complete: "Complete",
  short: (kinds: number, pieces: number) =>
    `Missing ${counted(kinds, "type")}, ${counted(pieces, "piece")}`,
  shortHow: (buy: number, blueprint: number) =>
    [
      ...(buy > 0 ? [`${n(buy)} to buy`] : []),
      ...(blueprint > 0 ? [`${counted(blueprint, "blueprint")} not learned`] : []),
    ].join(" · ") || "All missing furnishings can be crafted",
  craftableKinds: (kinds: number) => `${counted(kinds, "type")} craftable`,
  claimable: (primogems: number) => `Primogems ×${n(primogems)}`,
  units: "Furnishings",
  columns: {
    item: "Furnishing",
    need: "Need",
    have: "Have",
    short: "Short",
    getting: "Source",
    usedBy: "Used in",
  },
  setColumns: {
    set: "Set",
    bag: "Inventory",
    craft: "Crafting",
    companions: "Companions",
    primogems: "Primogems",
  },
  usedBy: (sets: string[]) =>
    sets.length > 3
      ? `${sets.slice(0, 3).join(", ")} and ${n(sets.length - 3)} more`
      : sets.join(", "),
  onlyShort: "Missing only",
  noneShort: "The inventory has every furnishing needed",
  noneFurnishings: "No matching furnishings",
  getting: { craft: "Craftable", blueprint: "Blueprint not learned", buy: "Purchase" } as Record<
    string,
    string
  >,
  recipe: (parts: string[]) => `Recipe: ${parts.join(", ")}`,
  sources: (sources: string[]) => sources.join(", "),
  materials: "Crafting materials",
  materialsWhole: "Crafting materials (whole set)",
  materialShort: (count: number) => `${n(count)} short`,
  noMaterials: "No missing furnishings to craft",
  price: "Sold by Tubby: ",
  blueprintPrice: "Blueprint sold by Tubby: ",
  coins: "Realm Currency to buy",
  coinsWhole: "Realm Currency to buy (whole set)",
  coinsHave: (have: number) => `${n(have)} in inventory`,
  coinsNote:
    "Counts the blueprints not learned (set blueprints included) and the furnishings to buy that Tubby sells.",
  coinsOther: (kinds: number) =>
    `${n(kinds)} more ${kinds === 1 ? "is" : "are"} not sold by Tubby and must be obtained elsewhere.`,
  materialsEnough: "The inventory has enough materials",
  copyName: "Click to copy the name",
  copied: "Copied",
  characterClaimable: (count: number, primogems: number) =>
    `${counted(count, "claim")} left · Primogems ×${n(primogems)}`,
  none: "No matching sets",
  noneCharacters: "No matching characters",
  allClaimed: "No companion Primogems to claim (all claimed, or the characters are not owned yet)",
  notRead: "Furnishing sets were not read in this snapshot.",
}

export const furnishingCodexPage: Text["furnishingCodexPage"] = {
  learned: "Blueprints learned",
  learnedLine: "Counts only the furnishings crafted from a blueprint",
  held: "In inventory",
  heldLine: "Furnishings placed in the realm cannot be read and are not in the inventory counts",
  kinds: "types",
  noBlueprints: "Learned furnishing blueprints were not read in this snapshot.",
  noBag:
    "This snapshot has no furnishing counts from the inventory. Log in to the game with auto sync on to read them.",
  notRead: "Furnishing blueprints and inventory furnishings were not read in this snapshot.",
  categories: "Category",
  allCategories: (learned, total) =>
    learned === undefined ? "All categories" : `All categories · ${n(learned)} / ${n(total)}`,
  noBlueprint: "No blueprint",
  search: "Search furnishings",
  rarity: "Rarity",
  allRarities: "All rarities",
  columns: {
    item: "Furnishing",
    origin: "Source",
    have: "Inventory",
    status: "Status",
  },
  placeLabel: "Placement",
  places: { all: "All placements", indoor: "Indoor", outdoor: "Outdoor" },
  kindLine: of => {
    const types = of.types.join(", ")
    const place = [...(of.indoor ? ["Indoor"] : []), ...(of.outdoor ? ["Outdoor"] : [])].join(", ")
    return [of.category, types, ...(/Indoor|Outdoor/.test(types) ? [] : [place])].join(" · ")
  },
  origins: { all: "All", craft: "Craftable", tubby: "Sold by Tubby", other: "Other" },
  blueprints: {
    all: "All",
    learned: "Blueprint learned",
    notLearned: "Blueprint not learned",
    none: "No blueprint",
    notRead: "Blueprint not read",
  },
  bagNotRead: "Inventory count not read",
  maybePlaced: "None in inventory, may be placed",
  noMatch: "No matching furnishings",
}

export const fishingPage: Text["fishingPage"] = {
  title: "Fishing Exchange",
  done: "Exchanged",
  readyCount: (count: number) => `${counted(count, "item")} available`,
  readyLine: "Each item is counted alone, without setting aside the fish others need",
  notRead: "Fishing exchanges were not read in this snapshot.",
  someNotRead: (count: number) =>
    `Whether ${counted(count, "item")} ${count === 1 ? "was" : "were"} exchanged was not read in this snapshot, so ${count === 1 ? "it is" : "they are"} not counted under ${quoted("Fish still needed")}.`,
  fish: "Fish still needed",
  fishNote: "For all items not exchanged",
  allRegions: "All",
  filters: { all: "All", todo: "Not exchanged", ready: "Available", done: "Exchanged" },
  columns: {
    item: "Item",
    type: "Type",
    region: "Region",
    cost: "Fish needed",
    status: "Status",
  },
  search: "Search items or fish",
  anyRegion: "Any region",
  progress: (done: number, total: number) => `Exchanged ${n(done)} / ${n(total)}`,
  weapon: "Weapon",
  status: { done: "Exchanged", ready: "Available", short: "Not enough", notRead: "Not read" },
  allDone: "All items are exchanged.",
  noMatch: "No matching items",
}

export const spincrystalPage: Text["spincrystalPage"] = {
  title: "Spincrystals",
  had: "Obtained",
  placed: "Owned",
  placedLine: "Placed in the Serenitea Pot",
  bag: "In inventory",
  bagLine: "Can be played once placed in the Serenitea Pot",
  notPlacedRead: "Not read",
  realmNote:
    "This snapshot has no list of Spincrystals placed in the Serenitea Pot (there is no data while none are placed), so only the inventory is counted.",
  areas: "Regions",
  allAreas: "All",
  filters: { all: "All", placed: "Owned", bag: "In inventory", none: "Not owned" },
  columns: { label: "No.", song: "Song title", hint: "Location", status: "Status" },
  status: { placed: "Owned", bag: "In inventory", none: "Not owned" } as Record<string, string>,
  noMatch: "No matching Spincrystals",
  search: "Search spincrystals",
  openMap: (label: string) => `View ${label} on the Kongying Tavern map`,
  location: (index: number) => `Location ${n(index)}`,
}

export const cookingPage: Text["cookingPage"] = {
  shown: (shown: string, total: string) => `Showing ${shown} / ${total}`,
  title: "Cooking",
  learned: "Learned",
  mastered: "Proficiency complete",
  masteredLine: "Can be cooked automatically",
  specials: "Special dishes",
  specialsLine: "In the Archive",
  specialsNotRead: "Not read",
  allTypes: "All",
  types: {
    heal: "Recovery Dish",
    attack: "ATK-Boosting Dish",
    defense: "DEF-Boosting Dish",
    adventure: "Adventurer's Dish",
  },
  filters: {
    all: "All",
    unlearned: "Not learned",
    learning: "Incomplete",
    mastered: "Complete",
  },
  shownMenu: "Show",
  shownHidden: (count: number) => `Show · ${n(count)} hidden`,
  shownLine: "When on, such recipes are listed and counted even if not learned.",
  shownEnded: "Recipes past their deadline",
  shownEndedHint: "Events, collabs and the like that have ended",
  shownOtherServer: "Recipes of other servers",
  shownOtherServerHint: "Not given on this account's server",
  search: "Search dishes",
  columns: {
    recipe: "Dish",
    type: "Type",
    proficiency: "Proficiency",
    special: "Special dish",
    source: "How to obtain",
    status: "Status",
  },
  status: { unlearned: "Not learned", learning: "Incomplete", mastered: "Complete" },
  allRarities: "All rarities",
  specialFilters: {
    all: "All",
    any: "Has a special dish",
    had: "In the Archive",
    notHad: "Not obtained",
    notOwned: "Character not owned",
  },
  level: (level: number, most: number) => `${level}\u00a0/\u00a0${most}`,
  ingredients: "Ingredients",
  ingredient: (name: string, count: number) => `${name} ×${count}`,
  autoCook: (most: number) => `Can be cooked automatically at Proficiency ${most}`,
  special: "Special dish",
  specialHow: (character: string) => `${character} may make it when cooking this dish`,
  specialStatus: {
    had: "In the Archive",
    notHad: "Not obtained",
    notOwned: "Character not owned",
    notRead: "Not read",
  },
  questTypes: {
    archon: "Archon Quest",
    world: "World Quest",
    legend: "Story Quest",
    commission: "Commission",
    event: "Event Quest",
  },
  source: {
    starter: "Known from the start",
    reputation: (city: string, level: number) =>
      `Reward for reaching Reputation Lv. ${level} (${city})`,
    quest: (type: string, quest: string) => `Reward from the ${type} ${quoted(quest)}`,
    separator: "; ",
  },
  noMatch: "No matching dishes",
  notRead: "Recipes were not read in this snapshot.",
}

export const achievementPage: Text["achievementPage"] = {
  title: "Achievements",
  todo: "Incomplete",
  todoValue: (count: number) => n(count),
  primogemsLeft: "Primogems left to earn",
  byState: "Completion",
  filters: { all: "All", done: "Completed", todo: "Incomplete" },
  search: "Search achievements",
  guideKeyword: (title: string) => `${title} Achievement`,
  byVersion: "Version",
  allVersions: "All versions",
  sort: "Sort",
  sorts: { game: "Default", recent: "Completion time" },
  hiddenShown: "Hidden achievements",
  shown: (shown: string, total: string) => `Showing ${shown} / ${total}`,
  goals: "Categories",
  allGoals: "All categories",
  hidden: "Hidden",
  done: "Completed",
  notDone: "Not completed",
  primogems: (count: number) => `${count} Primogems`,
  quest: {
    world: "World Quest",
    archon: "Archon Quest",
    hangout: "Hangout",
    commission: "Commission",
  } as Record<string, string>,
  version: (version: string) => `Added in Version ${version}`,
  none: "No matching achievements",
  notRead: "Achievements were not read in this snapshot.",
}

const GUIDE = "原神游逸旅闻"
const GUIDE_AUTHOR = "栖霆杨 (Qitingyang)"

export const anecdotePage: Text["anecdotePage"] = {
  title: "Travelers' Tales",
  named: (character: string, title: string) => `${character}: ${title}`,
  summary: (total: number, hidden: number) => `${counted(total, "anecdote")} (${n(hidden)} hidden)`,
  lastWish: (at: string) => `Last wish ${at}`,
  laumaChip: { yes: "Has Lauma", no: "No Lauma" },
  laumaTip: { yes: "Click to see the difference", no: "Click to see the difference" },
  laumaTitle: "With or without Lauma",
  laumaLabel: (chip: string) => `${chip}: with or without Lauma`,
  laumaAuto: "Determined automatically from the account's characters; nothing to choose.",
  laumaWith: (total: number, choice: string, farewell: string, seals: number) =>
    `With Lauma: ${counted(total, "anecdote")}. ${quoted(farewell)} appears after ${quoted(choice)} is completed once (${counted(seals, "Stamp")}).`,
  laumaWithout: (total: number, choice: string, farewell: string, days: number) =>
    `Without Lauma: ${counted(total, "anecdote")}. ${quoted(farewell)} does not appear; ${quoted(choice)} must be completed on ${n(days)} consecutive days, 1 Stamp per day.`,
  laumaSeals: (withHer: number, without: number) =>
    `So the Stamp totals differ: ${n(withHer)} with Lauma, ${n(without)} without.`,
  onlyTodo: "Incomplete only",
  onlyHidden: "Hidden only",
  shown: (shown: string, total: string) => `Showing ${shown} / ${total}`,
  search: "Search anecdotes",
  full: (seals: number, primogems: number) =>
    `${seals} Anecdote Stamps collected. Claim the reward (${primogems} Primogems) in the game; new anecdotes appear only after that.`,
  done: "Completed",
  doneLine: (waiting: number, unmet: number) =>
    `${n(waiting)} pending · ${n(unmet)} not encountered`,
  seals: "Anecdote Stamps",
  sealsLine: (progress: number, target: number, primogems: number) =>
    `Next reward ${progress} / ${target} (Primogems ×${primogems})`,
  sealsFull: (progress: number, target: number) =>
    `Next reward ${progress} / ${target} · Ready to claim`,
  sealsNotRead: "Next reward progress not read",
  fastest: "Fastest finish",
  fastestValue: (days: number) => `About ${counted(days, "day")}`,
  fastestDone: "All completed",
  fastestLine: (hidden: number, normal: number) =>
    `Remaining: ${n(hidden)} hidden · ${n(normal)} regular`,
  fastestShort: (days: number) =>
    days > 0 ? `Fastest: about ${counted(days, "day")}` : "All completed",
  how: "How it is calculated",
  howTitle: "How it is calculated",
  howTotal: (total: number, hidden: number, withoutLauma: number, farewell: string, has: boolean) =>
    `Total: ${counted(total, "anecdote")} (${n(hidden)} hidden). Without Lauma, ${quoted(farewell)} does not appear, so ${n(withoutLauma)} are counted. This account ${has ? "has" : "does not have"} Lauma (determined from the account's characters).`,
  howSeals: (
    daily: string,
    then: string,
    total: number,
    choice: string,
    farewell: string,
    seals: number,
    days: number,
    withHer: number,
    without: number,
    reward: number,
    primogems: number,
  ) =>
    `Stamps: 1 per anecdote, with two exceptions. ${quoted(daily)} gives 1 for each day completed, and ${quoted(then)} brings the pair to ${total}; with Lauma, ${quoted(choice)} gives 1 and ${quoted(farewell)} gives ${seals}, while without her ${quoted(choice)} must be completed on ${n(days)} days, 1 per day. So there are ${n(withHer)} in all with Lauma and ${n(without)} without. The number earned is taken from the game (every ${reward} Stamps can be exchanged for ${primogems} Primogems).`,
  howFastest: (
    hidden: number,
    normal: number,
    perDay: number,
    normalDays: number,
    chain: string | undefined,
    chainDays: number,
    days: number,
  ) => {
    const parts = [
      `Fastest: ${counted(hidden, "hidden anecdote")}, at most 1 per day → ${counted(hidden, "day")}`,
      `${counted(normal, "regular completion")} at ${perDay} per day → ${counted(normalDays, "day")}`,
      ...(chain ? [`${chain} → at least ${counted(chainDays, "day")}`] : []),
    ]
    return `${parts.join("; ")}. The longest of these: about ${counted(days, "day")}.`
  },
  chain: (names: string[]) => names.map(quoted).join(" → "),
  howNote:
    "Regular anecdotes refresh 0–5 a day and are often taken up by story quests; hidden ones trigger by chance, cannot be wished for, and need their actions done first, so it usually takes longer.",
  rulesButton: "How it works",
  rulesTitle: "How Travelers' Tales work",
  rulesHidden:
    "Hidden anecdotes trigger by chance, at most 1 per day. They cannot be wished for and do not appear again once completed.",
  rulesDaily:
    "Each day, 0–5 incomplete regular anecdotes appear on the map. A day with none is normal.",
  rulesQuests:
    "Story quests often take up the daily slots for regular anecdotes, so it is best to complete them first after logging in each day.",
  rulesTotals: (total: number, seals: number, withoutTotal: number, withoutSeals: number) =>
    `Completing all of them records ${counted(total, "anecdote")} and gives ${counted(seals, "Anecdote Stamp")}; without Lauma, ${n(withoutTotal)} and ${n(withoutSeals)}.`,
  rulesExtra: (
    daily: string,
    then: string,
    total: number,
    choice: string,
    farewell: string,
    pair: number,
    days: number,
  ) =>
    `There are more Stamps than anecdotes because of two exceptions: ${quoted(daily)} and ${quoted(then)} give ${total} together; ${quoted(choice)} and ${quoted(farewell)} give ${pair} together, and without Lauma the former must be completed on ${n(days)} days, ${counted(days, "Stamp")} in all.`,
  rulesSource: `Based on the guide ${quoted(GUIDE)} by Bilibili creator ${GUIDE_AUTHOR}.`,
  areas: "Region",
  allAreas: "All",
  characters: "Characters",
  allCharacters: (left: number) =>
    left > 0 ? `All characters · ${n(left)} left` : "All characters",
  gridNote: (others: number, all: number) =>
    `${counted(others, "more character")} done (turn off "Incomplete only" to show all ${n(all)})`,
  gridAll: (all: number) => `${counted(all, "character")}, newest first`,
  allDone: "All completed",
  areaList: (names: string[]) => names.join(", "),
  sectionInfo: (count: number, done: number, areas: string) =>
    `${counted(count, "anecdote")} · ${n(done)} completed · ${areas}`,
  entries: "Anecdotes",
  status: {
    recorded: "Recorded",
    waiting: "Pending",
    unmet: "Not encountered",
    absent: "Not counted",
  } as Record<string, string>,
  hidden: "Hidden",
  sealsTag: (seals: number) => `✦ ${seals}`,
  daily: "✦ 1/day",
  dailyDone: (days: number) => `${counted(days, "day")} so far`,
  pairTotal: (name: string, total: number) => `${total} in total with ${quoted(name)}`,
  repeatDays: (days: number, done: number) =>
    `Over ${n(days)} days · ${Math.min(done, days)}\u00a0/\u00a0${days}`,
  needsLauma: "Requires Lauma",
  absent: "Does not appear without Lauma; not counted in the total",
  hiddenLine: "Hidden anecdote: appears by chance, cannot be wished for, at most 1 per day",
  after: (name: string) => `Appears after ${quoted(name)}`,
  time: { day: "Appears only during the day", night: "Appears only at night" } as Record<
    string,
    string
  >,
  trigger: (how: string) => `Trigger: ${how}; appears by chance`,
  place: (place: string) => `Location: ${place}`,
  tips: "Tips",
  needAnecdote: (name: string) => quoted(name),
  needCharacter: (name: string) => `Own ${name}`,
  needMet: (what: string) => `Prerequisite: ${what}`,
  needDone: "Done",
  needOpen: (what: string) =>
    `Prerequisite: ${what} (not completed), so this anecdote will not appear yet`,
  needMissing: (what: string) =>
    `Prerequisite: ${what} (not met), so this anecdote will not appear yet`,
  needUnknown: (what: string) => `Prerequisite: ${what} (cannot be determined from this snapshot)`,
  unsure: (what: string) => `Unconfirmed: ${what}`,
  guideKeyword: title => `Genshin Impact Travelers' Tales ${title}`,
  source: `Each anecdote's location and prerequisites, and how hidden anecdotes trigger, are based on the guide ${quoted(GUIDE)} by Bilibili creator ${GUIDE_AUTHOR}`,
  openSource: "Open",
  openSourceLabel: `Open ${quoted(GUIDE)} in the browser`,
  openFailed: "Could not open the browser",
  none: "All completed",
  noMatch: "No matching anecdotes",
  notRead: "Travelers' Tales were not read in this snapshot.",
}

export const arcanaPage: Text["arcanaPage"] = {
  shown: (shown: string, total: string) => `Showing ${shown} / ${total}`,
  title: "Lunar Arcana",
  notRead: "Lunar Arcana were not read in this snapshot.",
  notReadDetail: "Return to the title screen and enter the game again to read them.",
  kinds: "Collected",
  kindsOf: (total: number) => `/ ${n(total)}`,
  copies: "Held",
  copiesUnit: "cards",
  spare: "Tradable",
  spareLine: "Copies beyond one of each",
  achievement: `Achievement ${quoted("Magnum Opus")}`,
  tiersOf: (total: number) => `/ ${n(total)} tiers`,
  tierLeft: (kinds: number) => `${n(kinds)} more for the next tier`,
  tiersDone: "All completed",
  tier: (kinds: number) => n(kinds),
  filterLabel: "Held",
  filters: { all: "All", held: "Held", missing: "Not held", duplicate: "Duplicates" },
  list: "Lunar Arcana",
  copyBox: "Copy Box code",
  boxCopied: "Box code copied",
  openSite: "Open exchange site",
  noMatch: "No matching Lunar Arcana",
  count: (count: number) => `×${n(count)}`,
  cardLabel: (full: string, count: number) =>
    `${full}, ${count > 0 ? `${counted(count, "copy", "copies")} held` : "not held"}`,
  fullName: (full: string) => full,
  held: (count: number) =>
    count > 1
      ? `${counted(count, "copy", "copies")} held (${n(count - 1)} tradable)`
      : `${counted(count, "copy", "copies")} held`,
  notHeld: "Not held",
  obtain: "How to obtain",
  obtainBody:
    "In Imaginarium Theater's Lunar Mode, complete every Arcana Challenge and clear Act 10 to draw a Lunar Arcanum, once each season.",
  trade: "Exchange",
  tradeBody:
    "In Co-Op Mode with friends (outside the Serenitea Pot), use the Lunar Arcana Case to exchange Lunar Arcana.",
  close: "Close",
  siteTitle: "Open the Lunar Arcana exchange site?",
  siteBody: "lunar.bettergi.com opens in your browser.",
  siteSends: (kinds: number, copies: number, uid: boolean) =>
    `lunar.bettergi.com opens in your browser with your card counts (${counted(kinds, "kind")}, ${counted(copies, "card")})${uid ? " and UID" : ""}. Confirm on the site to import them.`,
  siteCapped: (kinds: number) => `${counted(kinds, "kind")} held more than 9 times: imported as 9.`,
  siteNote: "The exchange site is run by BetterGI.",
  cancel: "Cancel",
  openFailed: "Could not open the browser",
}
