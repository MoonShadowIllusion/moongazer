// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

type City = { name: string; offerings: number[] }

// What miao-plugin calls a twin.
export const twinName = "空"

// The game calls each twin just Traveler, whatever the element.
export const travelerNames: Record<string, string> = {
  TravelerAnemo: "旅行者（风元素）",
  TravelerGeo: "旅行者（岩元素）",
  TravelerElectro: "旅行者（雷元素）",
  TravelerDendro: "旅行者（草元素）",
  TravelerHydro: "旅行者（水元素）",
  TravelerPyro: "旅行者（火元素）",
  TravelerCryo: "旅行者（冰元素）",
}

// How the game's Chinese text marks test and retired items.
export const unusedItem = /^\(test\)|（废弃）/

// Achievements the game's data has, not marked retired, that no player is known to have got; Snap's
// achievement list leaves them out too. 84517 (善事有善报) waits on commission quest 2005990.
export const unobtainableAchievements = new Set([84517])

// For the overview page. Written by hand: the game's city table has its names only in obfuscated
// fields, and the game's text has no names at all for offerings 1-9 or the theater's difficulties.
// Offerings are listed only under a city they are known to belong to: 9-24 by their scene point's
// area. 16 is in the Firmament, not a city; 19 has no point.
export const cities: Record<string, City> = {
  1: { name: "蒙德", offerings: [1] },
  2: { name: "璃月", offerings: [3, 8] },
  3: { name: "稻妻", offerings: [2, 4] },
  4: { name: "须弥", offerings: [5, 6] },
  5: { name: "枫丹", offerings: [7] },
  6: { name: "纳塔", offerings: [9] },
  7: { name: "挪德卡莱", offerings: [10, 11, 12, 13, 14, 15, 17, 18] },
  8: { name: "至冬", offerings: [20, 21, 22, 23, 24] },
}
export const offerings: Record<string, string> = {
  1: "忍冬之树",
  2: "神樱眷顾",
  3: "流明石触媒",
  4: "三界路飨祭",
  5: "梦之树",
  6: "甘露池",
  7: "露景泉",
  8: "祀珑典仪",
  9: "煅石之轮",
  10: "聚所·终夜长茔",
  11: "聚所·叮铃哐啷蛋卷工坊",
  12: "聚所·霜月之坊",
  13: "聚所·魔女的花园",
  14: "聚所·西风戍垒",
  15: "聚所·望崖营壁",
  17: "努尔寂石阵列",
  18: "幕形态黑体物质笼实验室",
  20: "聚所·汐歌洞窟",
  21: "聚所·巡猎者木屋",
  22: "聚所·科洛列夫茨基剧院",
  23: "聚所·特普洛绿洲",
  24: "聚所·皇家轨道运输局",
}
export const theaterLevels: Record<string, string> = {
  1: "简单",
  2: "普通",
  3: "困难",
  4: "卓越",
  5: "月谕",
}
// The materials page's tabs, in its order, each with the game types it shows in their order, by
// the game's English type names. A region's specialties not listed go after the listed ones
// in their tab; any other type goes after the listed ones under other.
export const materialTabs: Record<string, string[]> = {
  develop: [
    "Character EXP Material",
    "Weapon Enhancement Material",
    "Artifact Enhancement Material",
    "Character Ascension Material",
    "Character Level-Up Material",
    "Character Talent Material",
    "Weapon Ascension Material",
    "Character and Weapon Enhancement Material",
  ],
  currency: [
    "Common Currency",
    "Special Currency",
    "Limited Wishing Item",
    "Wishing Item",
    "Superior Voucher",
    "Common Voucher",
    "City States Sigil",
    "Sigil",
    "Challenge Result Item",
  ],
  specialty: [
    "Local Specialty (Mondstadt)",
    "Local Specialty (Liyue)",
    "Local Specialty (Inazuma)",
    "Local Specialty (Sumeru)",
    "Local Specialty (Fontaine)",
    "Local Specialty (Natlan)",
    "Local Specialty (Nod-Krai)",
    "Local Specialty (Snezhnaya)",
  ],
  food: ["Food", "Potion", "Recipe"],
  material: [
    "Cooking Ingredient",
    "Material",
    "Forging Ore",
    "Refinement Material",
    "Fish",
    "Bait",
    "Lantern Rite Material",
    "Dragonspine Material",
    "Fractured Fruit Shard",
    "Fractured Fruit Fragment",
    "Fractured Fruit Bit",
  ],
  item: [
    "Gadget",
    "Adventure Item",
    "Consumable",
    "Fireworks",
    "Fishing Rod",
    "Reliquary",
    "Character Outfits",
    "Forging Blueprint",
    "Crafting Blueprint",
    "Bait Blueprint",
    "Bundle",
    "Furnishing Blueprint",
    "Furnishing Set Blueprint",
  ],
  other: ["Quest Item", "Very Special Item"],
}

// Anecdotes that do not give one seal each, checked against two accounts' exports and a capture
// (2026-11-21). The game's table says none of this.
export const anecdoteRules = {
  // Heizou's "静待…" can come back on 1-5 days, a seal each day; "破案日" then tops the two up to
  // `total`.
  daily: { id: 101604, last: 101605, total: 6 },
  // Aino's "时间足够你道别" comes only for an account with Lauma, after "选择…", and gives `seals`.
  // Without her, "选择…" comes back on `days` days instead, a seal each day.
  lauma: { character: "Lauma", choice: 103702, farewell: 103703, seals: 5, days: 5 },
  // Entries that come one after another, a day apart at least: Heizou's and Sayu's, Aino's, and
  // Ineffa's and Jahoda's.
  chains: [
    [101604, 101701, 101605],
    [103702, 103703],
    [103602, 103604],
  ],
}

/** How to meet an anecdote, beyond what the game's table says. */
export type AnecdoteGuide = {
  /** Where it is met. */
  place: string
  /** What brings a hidden one on; it still comes only by chance. */
  trigger?: string
  /** Anecdotes to record first. */
  after?: number[]
  /** A main quest to finish first, by its last quest's id, with how to name it. */
  quest?: { id: number; name: string }
  /** A character the account has to have, by GOOD key. */
  owns?: string
  /** Advice the author confirmed. */
  tip?: string
  /** What the author has not confirmed yet. */
  unsure?: string
}

/**
 * Every anecdote's place, and for the hidden ones what brings them on, by the game's id. Drawn
 * from the Bilibili creator 栖霆杨's "原神游逸旅闻"
 * (https://www.bilibili.com/toy/genshin-travelers-tales), which the author let us use with credit
 * on 2026-11-21; written in our own words, but every entry must keep the meaning of the author's
 * text: check the original before rewording one, including in copy reviews. New anecdotes are
 * added here once that page has them. Times of day and the chains the game's table has come from the table instead.
 */
export const anecdoteGuide: Record<number, AnecdoteGuide> = {
  100001: { place: "蒙德城" },
  100002: { place: "蒙德城" },
  100101: { place: "璃月港" },
  100102: { place: "璃月港" },
  100103: { place: "遗珑埠" },
  100201: { place: "天衡山" },
  100202: { place: "璃月港" },
  100301: { place: "碧水原" },
  100302: { place: "碧水原" },
  100303: { place: "碧水原" },
  100304: { place: "璃月港" },
  100401: { place: "低语森林" },
  100402: { place: "蒙德城" },
  100403: { place: "坠星山谷" },
  100404: { place: "奔狼领" },
  100405: { place: "蒙德城" },
  100501: { place: "蒙德城" },
  100502: { place: "蒙德城" },
  100503: { place: "蒙德城" },
  100601: { place: "璃月港" },
  100602: { place: "璃月港" },
  100603: { place: "碧水原" },
  100701: { place: "奔狼领" },
  100702: { place: "清泉镇" },
  100703: { place: "奔狼领" },
  100704: { place: "奔狼领" },
  100801: { place: "璃月港" },
  100802: { place: "璃月港" },
  100803: { place: "摘星崖" },
  100804: { place: "坠星山谷" },
  100805: { place: "奔狼领" },
  100806: { place: "璃月港" },
  100901: { place: "云来海" },
  100902: { place: "云来海" },
  100903: { place: "天衡山" },
  101001: { place: "海祇岛" },
  101002: { place: "珊瑚宫" },
  101101: { place: "千风神殿" },
  101201: { place: "蒙德城" },
  101202: { place: "蒙德城" },
  101203: { place: "蒙德城" },
  101301: { place: "晨曦酒庄" },
  101401: { place: "璃月港" },
  101501: { place: "璃月港" },
  101502: { place: "璃月港" },
  101601: { place: "稻妻城" },
  101602: { place: "稻妻城" },
  101603: { place: "稻妻城" },
  101604: { place: "白狐之野" },
  101605: { place: "白狐之野", after: [101701] },
  101701: { place: "稻妻城", after: [101604] },
  101801: { place: "枫丹廷" },
  101802: { place: "枫丹廷" },
  101803: { place: "枫丹廷" },
  101901: { place: "稻妻城" },
  102001: { place: "枫丹廷" },
  102101: { place: "二净甸" },
  102102: { place: "二净甸" },
  102103: { place: "寂静园" },
  102201: { place: "鸣神大社" },
  102301: { place: "璃月港" },
  102302: { place: "璃月港" },
  102303: { place: "镇守之森" },
  102401: { place: "枫丹廷 · 灰河" },
  102501: { place: "枫丹动能工程科学研究院区" },
  102601: { place: "伊黎耶林区" },
  102602: { place: "枫丹廷" },
  102603: { place: "厄里那斯" },
  102701: { place: "塞洛海原（水下）" },
  102801: { place: "枫丹廷" },
  102802: { place: "枫丹廷" },
  102901: { place: "教令院 · 智慧宫" },
  103001: { place: "稻妻城" },
  103002: { place: "蒙德城 · 天使的馈赠" },
  103101: { place: "稻妻城 · 秋沙钱汤" },
  103102: { place: "稻妻城 · 秋沙钱汤" },
  103201: { place: "纳塔的合成台", trigger: "使用合成台后" },
  103301: { place: "纳塔的合成台", trigger: "使用合成台后" },
  103401: {
    place: "纳塔的冒险家协会",
    trigger: "与凯瑟琳对话后",
    unsure: "使用桑多涅与凯瑟琳对话时，可能不会出现",
  },
  103501: {
    place: "纳塔的冒险家协会",
    trigger: "与凯瑟琳对话后",
    unsure: "使用桑多涅与凯瑟琳对话时，可能不会出现",
  },
  103601: { place: "伦波岛 · 叮铃哐啷蛋卷工坊" },
  103602: { place: "伦波岛 · 叮铃哐啷蛋卷工坊" },
  103603: { place: "伦波岛 · 叮铃哐啷蛋卷工坊" },
  103604: { place: "伦波岛 · 叮铃哐啷蛋卷工坊" },
  103701: { place: "伦波岛 · 叮铃哐啷蛋卷工坊" },
  103702: { place: "伦波岛 · 叮铃哐啷蛋卷工坊" },
  103703: { place: "伦波岛 · 叮铃哐啷蛋卷工坊" },
  103801: { place: "伦波岛 · 叮铃哐啷蛋卷工坊" },
  104001: { place: "伦波岛 · 那夏镇 · 旗舰酒馆" },
  104002: {
    place: "伦波岛 · 那夏镇",
    quest: { id: 6020, name: "魔神任务「回望湮灭的月光」（空月之歌第四幕）" },
  },
  104101: { place: "伦波岛 · 那夏镇 · 秘闻馆" },
  104201: { place: "伦波岛 · 那夏镇" },
  104301: { place: "伦波岛 · 那夏镇" },
  104302: { place: "希汐岛 · 霜月之坊" },
  104401: { place: "伦波岛 · 那夏镇 · 旗舰酒馆" },
  104501: { place: "伦波岛 · 那夏镇 · 旗舰酒馆" },
  104601: { place: "伦波岛 · 空寂走廊" },
  104602: { place: "伦波岛 · 那夏镇" },
  104603: { place: "帕哈岛 · 终夜长茔" },
  104604: { place: "帕哈岛 · 终夜长茔" },
  104701: { place: "希汐岛 · 霜月之坊" },
  104702: { place: "希汐岛 · 霜月之坊" },
  104801: { place: "伦波岛 · 那夏镇" },
  104901: {
    place: "伦波岛 · 那夏镇 · 冒险家协会",
    trigger: "与凯瑟琳对话后",
    unsure: "使用桑多涅与凯瑟琳对话时，可能不会出现",
  },
  105001: { place: "伦波岛 · 那夏镇 · 合成台", trigger: "使用合成台后" },
  105101: {
    place: "伦波岛 · 那夏镇 · 伏尼契商会（地图上的钻石图标）",
    trigger: "与商会员工对话后",
  },
  105201: { place: "伦波岛 · 那夏镇 · 秘谜书屋", trigger: "与书屋店主对话后" },
  105301: { place: "帕哈岛 · 秘境「霜凝的机枢」", trigger: "在此圣遗物秘境消耗体力并离开后" },
  105401: { place: "帕哈岛 · 秘境「霜凝的机枢」", trigger: "在此圣遗物秘境消耗体力并离开后" },
  105501: { place: "梅洛彼得堡" },
  105601: { place: "沉玉谷·上谷" },
  105701: { place: "伦波岛 · 叮铃哐啷蛋卷工坊" },
  105702: { place: "聚所共建·望崖营壁" },
  105801: { place: "聚所共建·西风戍垒" },
  105901: { place: "伦波岛 · 那夏镇" },
  105902: { place: "伦波岛 · 叮铃哐啷蛋卷工坊" },
  106001: { place: "流泉之众" },
  106101: { place: "枫丹廷" },
  106301: { place: "碧水原" },
  106401: { place: "伦波岛 · 那夏镇 · 旗舰酒馆" },
  106601: { place: "伦波岛 · 那夏镇 · 旗舰酒馆" },
  106701: { place: "璃月港" },
  106801: {
    place: "蒙德城",
    quest: { id: 16011, name: "法尔伽的传说任务「致予远征之人」（天狼之章第一幕）" },
  },
  106802: { place: "蒙德城", after: [106801] },
  106901: { place: "伦波岛 · 那夏镇 · 合成台", trigger: "使用合成台后" },
  107001: {
    place: "伦波岛 · 那夏镇 · 冒险家协会",
    trigger: "与凯瑟琳对话后",
    unsure: "使用桑多涅与凯瑟琳对话时，可能不会出现",
  },
  107101: {
    place: "聚所共建·西风戍垒台阶下",
    trigger: "与聚所对话后",
    unsure: "可能需先记录「诺艾尔·剑术」",
  },
  107201: { place: "伦波岛 · 那夏镇 · 秘谜书屋", trigger: "与书屋店主对话后" },
  107301: {
    place: "烟硌山峰 · 秘境「月童的库藏」",
    trigger: "在此圣遗物秘境消耗体力并离开后",
  },
  107401: { place: "聚所共建·西风戍垒", trigger: "与聚所对话后" },
  107501: { place: "蒙德城", quest: { id: 6017, name: "魔神任务「真实之月」（空月之歌第八幕）" } },
  107601: {
    place: "蒙德城",
    trigger: "与凯瑟琳对话后",
    after: [107501],
    unsure: "使用桑多涅与凯瑟琳对话时，可能不会出现",
  },
  107701: { place: "至冬堡" },
  107801: {
    place: "至冬堡",
    quest: { id: 76117, name: "世界任务「曾抛弃过去的人」" },
    owns: "Jahoda",
  },
  107901: { place: "老庭院餐厅内" },
  108001: { place: "至冬堡的商店（地图上的钻石图标）" },
  108101: { place: "科洛列夫茨基剧院" },
  108102: { place: "科洛列夫茨基剧院外", after: [108101] },
  108103: { place: "至冬堡", after: [108101] },
  108104: { place: "至冬堡", after: [108103] },
  108201: { place: "老庭院餐厅内" },
  108301: {
    place: "至冬堡的冒险家协会",
    trigger: "与凯瑟琳对话后",
    tip: "请使用桑多涅以外的角色与凯瑟琳对话",
  },
  108401: { place: "科洛列夫茨基剧院门口", trigger: "路过时" },
  108501: { place: "科洛列夫茨基剧院内", trigger: "在剧院内走动时" },
  108601: { place: "科洛列夫茨基剧院门口", trigger: "路过时", after: [108401] },
  108701: { place: "首领「游雪的护刃」附近", trigger: "路过首领附近时" },
  108801: { place: "首领「游雪的护刃」附近", trigger: "路过首领附近时" },
  108901: { place: "秘境「逆悬的冰河」", trigger: "在此圣遗物秘境消耗体力并离开后" },
  109001: { place: "秘境「逆悬的冰河」", trigger: "在此圣遗物秘境消耗体力并离开后" },
  109101: { place: "秘境「荒坠的圣迹」", trigger: "在此天赋书秘境消耗体力并离开后" },
  109201: { place: "列车总站", trigger: "在站台用「灰眸」召唤列车后" },
  109301: { place: "列车总站", trigger: "在站台用「灰眸」召唤列车后" },
  109401: { place: "凝露镇", trigger: "用「灰眸」召唤列车后" },
  109501: { place: "海屑镇", trigger: "到车站时", after: [108601] },
  109601: {
    place: "海屑镇",
    trigger: "从镇子上方的传送锚点转身上楼梯，一直走到尽头时",
    after: [109501],
  },
  109701: { place: "海屑镇", trigger: "到达达利亚家门口时", after: [109501] },
}

/** What an account needs before a quest can be taken. */
export type QuestNeed = {
  /** Characters the account has to have, by GOOD key. */
  characters?: string[]
  /** True when any one of them will do. */
  any?: true
  /** The level they have to be. */
  level?: number
  /** The friendship level they have to be at. */
  friendship?: number
  /** It waits after the quest before it: 7 days, for the weekly reset, or for the next day. */
  wait?: "sevenDays" | "weekly" | "daily"
}

const atLevel70 = (character: string): QuestNeed => ({ characters: [character], level: 70 })
const intelGatherer: QuestNeed = { characters: ["Nefer", "Jahoda"], any: true }
const linnea = (friendship: number, quests: number[]) =>
  Object.fromEntries(quests.map(id => [id, { characters: ["Linnea"], friendship }]))
const waiting = (wait: QuestNeed["wait"], quests: number[]) =>
  Object.fromEntries(quests.map(id => [id, { wait }]))

/**
 * What world quests need, by main quest id. The game's tables no longer say, so this is written by
 * hand: only facts that two of the Genshin Impact Wiki (Fandom), the BWIKI (wiki.biligame.com/ys),
 * the game's own text and tables, official posts and guides agree on.
 */
export const questNeeds: Record<number, QuestNeed> = {
  // Witch's Homework and Witch's Revelation: the game's text says to have the character at Lv. 70;
  // the wikis name whose each is.
  10003: atLevel70("Fischl"),
  10004: atLevel70("Mona"),
  10005: atLevel70("Albedo"),
  10006: atLevel70("Durin"),
  10007: atLevel70("Venti"),
  10008: atLevel70("Razor"),
  10009: atLevel70("Sucrose"),
  10010: atLevel70("Klee"),
  70074: atLevel70("Varka"),
  70092: atLevel70("Prune"),
  70096: atLevel70("Lohen"),
  76159: atLevel70("Nicole"),
  74692: atLevel70("Diona"),
  74693: atLevel70("Cyno"),
  74694: atLevel70("Beidou"),
  74695: atLevel70("Wriothesley"),
  74696: atLevel70("Qiqi"),
  74697: atLevel70("YumemizukiMizuki"),
  74698: atLevel70("YaeMiko"),
  // Started in the world with the character in the party (both wikis).
  76069: { characters: ["Varka"] },
  76076: { characters: ["Flins", "Illuga"], any: true },
  76087: { characters: ["Flins"] },
  // Started by reaching a friendship level with the character (both wikis).
  71163: { characters: ["Zibai"], friendship: 6 },
  // Linnea's Naturalist Archive: plant, mineral and animal research, each kind's special lecture
  // after its four, open at her friendship levels 1, 3 and 5 (the game's text, Fandom). Special
  // Research: Melusine? follows Animal Research: Frostfin Whales (both wikis).
  ...linnea(1, [76198, 76199, 76200, 76201, 76170]),
  ...linnea(3, [76194, 76195, 76196, 76197, 76171]),
  ...linnea(5, [76189, 76190, 76191, 76192, 76172, 76193]),
  // Intel quests: only members of the Curatorium of Secrets gather intel (the game's text, both
  // wikis); the last three are each one's own, then both's.
  76042: intelGatherer,
  76043: intelGatherer,
  76044: intelGatherer,
  76114: intelGatherer,
  76115: intelGatherer,
  76077: { characters: ["Nefer"] },
  76117: { characters: ["Jahoda"] },
  76129: { characters: ["Nefer", "Jahoda"] },
  // Started by one's intel gathering on a resident (both wikis).
  76126: { characters: ["Jahoda"] },
  76138: { characters: ["Nefer"] },
  76139: { characters: ["Nefer"] },
  76153: { characters: ["Jahoda"] },
  // Silvermoon Hall: Selenic Chronicles (both wikis).
  ...waiting(
    "sevenDays",
    [
      76035, 76036, 76029, 76030, 76031, 76051, 76054, 76050, 76049, 76060, 76052, 76118, 76120,
      76121, 76119, 76123,
    ],
  ),
  // Secret Tsarist Assignment (the game's text, Fandom; which quests are its, by their tag
  // MAINQUEST_TAG_SNEZ_QUEEN and their rewards).
  ...waiting(
    "weekly",
    [
      77665, 77666, 77667, 77668, 77669, 77681, 77682, 77683, 77684, 77685, 77686, 77689, 77690,
      77691, 77692, 77693, 77694,
    ],
  ),
  // Palace Maid's Discipline: six quests that take six calendar days (the official post, Fandom).
  ...waiting("daily", [77260, 77261, 77262, 77263, 77264]),
}

/**
 * What to call the world quests that the game ties together with a mainQuestTag: its text names the
 * first two series, and the third after the system whose places its quests open and complete.
 */
export const questSeries: Record<string, string> = {
  MAINQUEST_TAG_FLOWERLAND: "伴月纪闻",
  MAINQUEST_TAG_SNEZ_QUEEN: "冰宫密令",
  MAINQUEST_TAG_THESPIA: "聚所",
}

/**
 * Sandrone's tea parties: the world quests whose quest menu shows the tea table item (`item`).
 * Their text says to seat her at it, and their steps call it her tea party.
 */
export const teaParties: { item: number; series: string; needs: QuestNeed } = {
  item: 220132,
  series: "桑多涅的茶会",
  needs: { characters: ["Sandrone"] },
}

/**
 * Where each shop that sells recipes is, by ShopGoodsExcelConfigData's shopType: the game data
 * names no shop. Written from the Genshin Impact Wiki (Fandom) in our own words, with the names
 * checked against the game's text.
 */
export const shopSources: Record<number, string> = {
  1005: "蒙德城·猎鹿人（莎拉）购买",
  1010: "璃月港·万民堂（卯师傅）购买",
  1012: "蒙德城·天使的馈赠（查尔斯）购买",
  1019: "璃月港·琉璃亭（璃彩）购买",
  1020: "璃月港·新月轩（月疏）购买",
  1021: "璃月港·不卜庐（阿桂）购买",
  1031: "轻策庄（小白）购买",
  1034: "望舒客栈（菲尔戈黛特）购买",
  1055: "离岛（凉子）购买",
  1058: "稻妻城·志村屋（志村勘兵卫）购买",
  1060: "稻妻城·木南料亭（木南杏奈）购买",
  1073: "须弥城·兰巴德酒馆（兰巴德）购买",
  1080: "奥摩斯港（贾汉吉尔）购买",
  1087: "须弥城·普斯帕咖啡馆（恩忒卡）购买",
  1088: "阿如村（阿扎莱）购买",
  1094: "枫丹廷·德波大饭店（桑格内蒂）购买",
  1097: "枫丹廷·瓦萨里回廊（路易）购买",
  1100: "枫丹廷·露泽咖啡厅（阿鲁埃）购买",
  1104: "梅洛彼得堡·特许食堂（韦尔赛）购买",
  1109: "遗珑埠·连芳茶点（连芳）购买",
  1113: "圣火竞技场·扎坎小吃摊（夏安卡）购买",
  1116: "圣火竞技场（西帕克）购买",
  1130: "那夏镇·「斯佩兰扎」（卡嘉）购买",
  1133: "那夏镇（林布）购买",
  1138: "那夏镇·「旗舰」（德米安）购买",
  1151: "至冬堡·老庭院餐厅（布图琳娜）购买",
  1152: "至冬堡·炉灰区「格瓦斯尼克」（齐良诺夫）购买",
  1160: "曙光车站·曙光餐厅（杜斯塔娅）购买",
  1161: "新基捷城·「熔炉石窖」（莎别夏）购买",
  31001: "活动「杯中遥吟之歌」期间向格奥尔格购买（2022年10月17日截止）",
}

/**
 * Where recipes are obtained, by recipe id: those no shop, quest or reputation reward in the game
 * data gives, and those of time-limited events. An entry here replaces what the game data says.
 * Written the same way as shopSources.
 */
export const recipeSources: Record<number, string> = {
  1101: "魔神任务「留云」中获得；也可在璃月的宝箱中获得",
  1102: "璃月的精致的宝箱随机获得",
  1503: "安饶之野：完成伦图的挑战后与他对话获得",
  1601: "完成世界任务「厨子的诉说」获得",
  2003: "风龙废墟中央高塔顶部附近的宝箱获得",
  2009: "完成世界任务「啊，新鲜的肉！」获得",
  2010: "活动「异乡食记」奖励（2021年4月1日截止）",
  2101: "在望舒客栈的厨房调查获得",
  2103: "魔神任务「留云」中获得",
  2104: "魔神任务「留云」中获得",
  2116: "世界任务「秘谷侠隐」中获得",
  2118: "完成游逸旅闻「嘉明·好好味」获得",
  2501: "世界任务「将夜晚放还于夜晚」中，雷格巴旁的宝箱获得",
  2506: "纳塔的普通的宝箱获得",
  2507: "沃陆之邦：与加莫莉对话获得",
  2601: "蓝珀湖的精致的宝箱获得",
  2701: "永凝冻土的精致的宝箱获得",
  2702: "古兽冰原的精致的宝箱获得",
  2704: "特普洛绿洲：完成世界任务「酒瓶里的乌云」后与米提亚对话获得",
  3003: "通关秘境「鹰之门」获得（需冒险等阶 21）",
  3006: "风龙废墟的珍贵的宝箱获得；或传说任务「他乡之食」中获得",
  3007: "通关秘境「北风之狼的庙宇」获得（需冒险等阶 15）",
  3009: "望风角：与芬德对话获得",
  3012: "传说任务「实验之二，世界」中获得",
  3014: "活动「异乡食记」奖励（2021年4月1日截止）",
  3017: "风息山完成限时挑战后的精致的宝箱获得",
  3116: "喜茶联动：游戏邮件全服发放（2023年9月27日截止）",
  3117: "喜茶联动：游戏邮件全服发放（2023年9月27日截止）",
  3118: "活动「有朋自远方来」任务「有朋自远方来·其一」奖励（2024年3月4日截止）",
  3119: "活动「有朋自远方来」任务「有朋自远方来·其二」奖励（2024年3月4日截止）",
  3120: "活动「有朋自远方来」任务「有朋自远方来·其三」奖励（2024年3月4日截止）",
  3121: "活动「有朋自远方来」任务「有朋自远方来·其四」奖励（2024年3月4日截止）",
  3123: "世界任务「仙山有茗，名以翘英」中获得",
  3204: "完成世界任务「执望三千里」获得",
  3205: "传说任务「愿与君同」中获得",
  3209: "活动「韶光抚月」任务「机关烹饪之法·之二」奖励（2021年10月11日截止）",
  3210: "活动「韶光抚月」任务「机关烹饪之法·之三」奖励（2021年10月11日截止）",
  3211: "活动「韶光抚月」任务「机关烹饪之法·之一」奖励（2021年10月11日截止）",
  3212: "完成世界任务「寝子是只猫·神社食谱」获得",
  3220: "活动「堇庭华彩」任务「关于拯救狸猫合影板这件事」奖励（2022年4月25日截止）",
  3221: "寿司郎联动兑换码（2024年，国际服）；游戏邮件全服发放（2025年2月12日截止）",
  3305: "必胜客联动：游戏邮件全服发放（2022年9月28日截止）",
  3306: "必胜客联动：游戏邮件全服发放（2022年9月28日截止）",
  3316: "必胜客联动：游戏邮件全服发放（2023年4月12日截止）",
  3404: "海沫村：为瑟琳庆祝生日后获得",
  3501: "涌流地：击败敌人后的精致的宝箱获得",
  3502: "圣火竞技场·扎坎小吃摊：与夏安卡对话获得",
  3503: "坚岩隘谷：击败敌人后的精致的宝箱获得",
  3504: "坚岩隘谷：瞭望塔顶上的精致的宝箱获得",
  3505: "踞石山：瞭望塔顶上的精致的宝箱获得",
  3506: "万火之瓯：击败敌人后的精致的宝箱获得",
  3508: "奥奇卡纳塔：完成限时挑战后的精致的宝箱获得",
  3509: "纳塔的精致的宝箱获得",
  3511: "在「沃陆之邦」操作果饮机器获得",
  3512: "传说任务「收幕！将夏夜染作缤纷！」中获得",
  3513: "浪浪湾：完成哈雅库的送餐挑战获得",
  3514: "悠悠集市：先后与拉威亚、特乌兹特利对话获得",
  3601: "完成游逸旅闻「伊涅芙·事关蛋卷」获得",
  3602: "霜月之坊的精致的宝箱获得",
  3609: "挪德卡莱的精致的宝箱获得",
  3610: "虚海望：交给别蕾娜18个新鲜的黑麦后的精致的宝箱获得",
  3611: "虚海望：交给别蕾娜18个新鲜的黑麦获得",
  3702: "古兽冰原的精致的宝箱获得",
  3703: "白桦雪葬地入口处的精致的宝箱获得",
  3706: "至冬的精致的宝箱获得",
  3709: "新基捷城的精致的宝箱获得",
  3710: "新基捷城市区：完成弗拉斯特的挑战后的第二个奖励宝箱获得",
  3712: "世界任务「宫廷女仆的自我修养」中获得",
  3901: "肯德基联动：游戏邮件全服发放（2024年8月28日截止）",
  3902: "网页活动「提瓦特心意速递」奖励（2024年10月7日截止，无其他途径）",
  3903: "脉动联动：游戏邮件全服发放（2026年1月14日截止）",
  3904: "肯德基联动：游戏邮件全服发放；或国服联动兑换码所得「乔装晚宴的邀请函」（均于2025年7月30日截止）",
  3905: "肯德基联动：游戏邮件全服发放；或国服联动兑换码所得「乔装晚宴的邀请函」（均于2025年7月30日截止）",
  3906: "瑞幸咖啡联动：游戏邮件全服发放（2027年1月20日截止）；或瑞幸 App 抽奖获得",
  4002: "活动「异乡食记」奖励（2021年4月1日截止）",
  4101: "传说任务「料理对决」中获得",
  4102: "传说任务「向蒙德进发」中获得",
  4105: "活动「彩鹞栉春风」奖励（2024年2月26日截止）",
  4106: "活动「春曦画桃符」任务「璃月港佳节兴，八奇现瘴疠隐」奖励（2025年2月9日截止）",
  4107: "完成「奔霄颂玉轮」第三幕「在人间」获得",
  4108: "活动「银翎溯月，玄鸟结璘」任务「超越时空的料理」奖励（2026年10月12日截止）",
  4203: "活动「韶光抚月」任务中获得（2021年10月11日截止）",
  4204: "活动「飞彩镌流年」奖励（2022年2月12日截止）",
  4205: "必胜客联动：游戏邮件全服发放（2023年4月12日截止）",
  4303: "必胜客联动：游戏邮件全服发放（2022年9月28日截止）",
  4403: "活动「蔷薇与铳枪」任务奖励（2024年1月8日截止）",
  4405: "活动「和旋舞剧」奖励（2025年5月26日截止）",
  4501: "「回声之子」部族声望达到 2 级获得",
  4502: "「流泉之众」部族声望达到 2 级获得",
  4503: "「悬木人」部族声望达到 2 级获得",
  4504: "「烟谜主」部族声望达到 2 级获得",
  4505: "「花羽会」部族声望达到 2 级获得",
  4506: "「沃陆之邦」部族声望达到 2 级获得",
  4507: "悠悠集市：「七色悠悠像」全部上色后的华丽的宝箱获得",
  4901: "肯德基联动：游戏邮件全服发放（2024年8月28日截止）",
  4902: "美国麦当劳联动兑换码（国际服，2024年10月29日截止）",
  4903: "肯德基联动：游戏邮件全服发放；或国服联动兑换码所得「乔装晚宴的邀请函」（均于2025年7月30日截止）",
  4904: "日本麦当劳联动（国际服，2026年12月8日截止）",
  4905: "多邻国联动兑换码（国际服，2026年1月31日截止）",
  4906: "日本芭斯罗缤联动兑换码（国际服，2026年12月6日截止）",
  5101: "庆云顶上空浮岛的华丽的宝箱获得",
  5502: "纳塔六个部族的部族声望均达到 4 级获得",
}

/**
 * Where furnishings are obtained that the game data names no source for, by furnishing id: only
 * those known to have been given out.
 */
export const furnishingSources: Record<number, string> = {
  362220: "必胜客联动活动获取",
  363105: "Google Play 礼品卡活动获取",
  371129: "购买 3.3 版本纪行·珍珠之歌获取",
  374203: "Google Play 礼品卡活动获取",
  374311: "Google Play 礼品卡活动获取",
}

type WishBanner = {
  Version: string
  Order: number
  From: string
  To: string
  Type: number
  Name: string
  UpOrangeList: string[]
  UpPurpleList: string[]
}

/**
 * Event wish banners Snap.Metadata does not have yet, in its GachaEvent's fields but with the
 * featured items by Chinese name. From the game's wish notices. Generation fails once
 * Snap.Metadata has the same half of the version: remove them then.
 */
export const wishBanners: WishBanner[] = []

/**
 * The English of each Chinese text above that is written out, for generated/en/. The game's own
 * English where the game has the same text or its parts.
 */
export const translations: Record<string, string> = {
  "Google Play 礼品卡活动获取": "Obtained from the Google Play gift card promotion",
  必胜客联动活动获取: "Obtained from the Pizza Hut collaboration",
  "购买 3.3 版本纪行·珍珠之歌获取": "Obtained by purchasing the Gnostic Chorus in Version 3.3",
  "旅行者（风元素）": "Traveler (Anemo)",
  "旅行者（岩元素）": "Traveler (Geo)",
  "旅行者（雷元素）": "Traveler (Electro)",
  "旅行者（草元素）": "Traveler (Dendro)",
  "旅行者（水元素）": "Traveler (Hydro)",
  "旅行者（火元素）": "Traveler (Pyro)",
  "旅行者（冰元素）": "Traveler (Cryo)",
  蒙德: "Mondstadt",
  璃月: "Liyue",
  稻妻: "Inazuma",
  须弥: "Sumeru",
  枫丹: "Fontaine",
  纳塔: "Natlan",
  挪德卡莱: "Nod-Krai",
  至冬: "Snezhnaya",
  伴月纪闻: "Selenic Chronicles",
  冰宫密令: "Secret Tsarist Assignment",
  桑多涅的茶会: "Sandrone's Tea Party",
  聚所: "Meeting Point",
  忍冬之树: "Frostbearing Tree",
  神樱眷顾: "Sacred Sakura's Favor",
  流明石触媒: "Lumenstone Adjuvant",
  三界路飨祭: "Three Realms Gateway Offering",
  梦之树: "Tree of Dreams",
  甘露池: "Amrita Pool",
  露景泉: "Fountain of Lucine",
  祀珑典仪: "Rainjade Oblation",
  煅石之轮: "Tablet of Tona",
  聚所·终夜长茔: "Meeting Point: Final Night Cemetery",
  聚所·叮铃哐啷蛋卷工坊: "Meeting Point: Clink-Clank Krumkake Craftshop",
  聚所·霜月之坊: "Meeting Point: Frostmoon Enclave",
  聚所·魔女的花园: "Meeting Point: The Witch's Garden",
  聚所·西风戍垒: "Meeting Point: Favonius Keep",
  聚所·望崖营壁: "Meeting Point: Cliffwatch Camp",
  努尔寂石阵列: "Nuur Stone Circle",
  幕形态黑体物质笼实验室: "Curtain-Form Blackbody Containment Lab",
  聚所·汐歌洞窟: "Meeting Point: Tidesong Cavern",
  聚所·巡猎者木屋: "Meeting Point: Huntsman's Cabin",
  聚所·科洛列夫茨基剧院: "Meeting Point: The Korolevskiy Theater",
  聚所·特普洛绿洲: "Meeting Point: Teplo Oasis",
  聚所·皇家轨道运输局: "Meeting Point: Royal Railway Transport Bureau",
  简单: "Easy",
  普通: "Normal",
  困难: "Hard",
  卓越: "Visionary",
  月谕: "Lunar",
  蒙德城: "Mondstadt",
  璃月港: "Liyue Harbor",
  遗珑埠: "Yilong Wharf",
  天衡山: "Mt. Tianheng",
  碧水原: "Bishui Plain",
  低语森林: "Whispering Woods",
  坠星山谷: "Starfell Valley",
  奔狼领: "Wolvendom",
  清泉镇: "Springvale",
  摘星崖: "Starsnatch Cliff",
  云来海: "Sea of Clouds",
  海祇岛: "Watatsumi Island",
  珊瑚宫: "Sangonomiya Shrine",
  千风神殿: "Thousand Winds Temple",
  晨曦酒庄: "Dawn Winery",
  稻妻城: "Inazuma City",
  白狐之野: "Byakko Plain",
  枫丹廷: "Court of Fontaine",
  二净甸: "Vissudha Field",
  寂静园: "Razan Garden",
  鸣神大社: "Grand Narukami Shrine",
  镇守之森: "Chinju Forest",
  "枫丹廷 · 灰河": "Court of Fontaine · Fleuve Cendre",
  枫丹动能工程科学研究院区: "Fontaine Research Institute of Kinetic Energy Engineering Region",
  伊黎耶林区: "Erinnyes Forest",
  厄里那斯: "Elynas",
  "塞洛海原（水下）": "Salacia Plain (underwater)",
  "教令院 · 智慧宫": "Akademiya · House of Daena",
  "蒙德城 · 天使的馈赠": "Mondstadt · Angel's Share",
  "稻妻城 · 秋沙钱汤": "Inazuma City · Aisa Bathhouse",
  纳塔的合成台: "A Crafting Bench in Natlan",
  使用合成台后: "After using the Crafting Bench",
  纳塔的冒险家协会: "The Adventurers' Guild in Natlan",
  与凯瑟琳对话后: "After talking to Katheryne",
  "使用桑多涅与凯瑟琳对话时，可能不会出现":
    "If you talk to Katheryne as Sandrone, this one may not appear",
  "伦波岛 · 叮铃哐啷蛋卷工坊": "Lempo Isle · Clink-Clank Krumkake Craftshop",
  "伦波岛 · 那夏镇 · 旗舰酒馆": "Lempo Isle · Nasha Town · The Flagship",
  "伦波岛 · 那夏镇": "Lempo Isle · Nasha Town",
  "魔神任务「回望湮灭的月光」（空月之歌第四幕）":
    'Archon Quest "An Elegy for Faded Moonlight" (Song of the Welkin Moon, Act IV)',
  "伦波岛 · 那夏镇 · 秘闻馆": "Lempo Isle · Nasha Town · Curatorium of Secrets",
  "希汐岛 · 霜月之坊": "Hiisi Island · Frostmoon Enclave",
  "伦波岛 · 空寂走廊": "Lempo Isle · Nothing Passage",
  "帕哈岛 · 终夜长茔": "Paha Isle · Final Night Cemetery",
  "伦波岛 · 那夏镇 · 冒险家协会": "Lempo Isle · Nasha Town · Adventurers' Guild",
  "伦波岛 · 那夏镇 · 合成台": "Lempo Isle · Nasha Town · Crafting Bench",
  "伦波岛 · 那夏镇 · 伏尼契商会（地图上的钻石图标）":
    "Lempo Isle · Nasha Town · Voynich Guild (the diamond icon on the map)",
  与商会员工对话后: "After talking to a Guild employee",
  "伦波岛 · 那夏镇 · 秘谜书屋": "Lempo Isle · Nasha Town · Mimisbrunnr Books",
  与书屋店主对话后: "After talking to the bookstore owner",
  "帕哈岛 · 秘境「霜凝的机枢」": 'Paha Isle · Domain "Frostladen Machinery"',
  在此圣遗物秘境消耗体力并离开后:
    "After spending Original Resin in this Domain of Blessing and leaving",
  梅洛彼得堡: "Fortress of Meropide",
  沉玉谷·上谷: "Chenyu Vale: Upper Vale",
  聚所共建·望崖营壁: "Joint Meeting Point Construction: Cliffwatch Camp",
  聚所共建·西风戍垒: "Joint Meeting Point Construction: Favonius Keep",
  流泉之众: "People of the Springs",
  "法尔伽的传说任务「致予远征之人」（天狼之章第一幕）":
    'Varka\'s Story Quest "To Those Who Embark on the Expedition" (Lupus Majoris Chapter, Act I)',
  聚所共建·西风戍垒台阶下: "Joint Meeting Point Construction: Favonius Keep, below the steps",
  与聚所对话后: "After talking to the Meeting Point",
  "可能需先记录「诺艾尔·剑术」": '"Noelle: Bladework" may need to be recorded first',
  "烟硌山峰 · 秘境「月童的库藏」": 'Ashveil Peak · Domain "Moonchild\'s Treasures"',
  "魔神任务「真实之月」（空月之歌第八幕）":
    'Archon Quest "True Moon" (Song of the Welkin Moon, Act VIII)',
  至冬堡: "Snezhnograd",
  "世界任务「曾抛弃过去的人」": 'World Quest "They Who Abandoned the Past"',
  老庭院餐厅内: "Inside Podvorye Restaurant",
  "至冬堡的商店（地图上的钻石图标）": "A shop in Snezhnograd (the diamond icon on the map)",
  科洛列夫茨基剧院: "The Korolevskiy Theater",
  科洛列夫茨基剧院外: "Outside The Korolevskiy Theater",
  至冬堡的冒险家协会: "The Adventurers' Guild in Snezhnograd",
  请使用桑多涅以外的角色与凯瑟琳对话:
    "Do not talk to Katheryne as Sandrone, or this one does not appear",
  科洛列夫茨基剧院门口: "At the door of The Korolevskiy Theater",
  路过时: "When passing by",
  科洛列夫茨基剧院内: "Inside The Korolevskiy Theater",
  在剧院内走动时: "When walking around inside the theater",
  "首领「游雪的护刃」附近": 'Near the boss "Guardian Blade of Drifting Snow"',
  路过首领附近时: "When passing near the boss",
  "秘境「逆悬的冰河」": 'Domain "Inverted Glacier"',
  "秘境「荒坠的圣迹」": 'Domain "Relics of the Fallen Grace"',
  在此天赋书秘境消耗体力并离开后:
    "After spending Original Resin in this Domain of Mastery and leaving",
  列车总站: "Central Station",
  "在站台用「灰眸」召唤列车后": "After calling the train with the Eye of Graeae at the platform",
  凝露镇: "Sretomorozsk",
  "用「灰眸」召唤列车后": "After calling the train with the Eye of Graeae",
  海屑镇: "Morepesok",
  到车站时: "When reaching the station",
  "从镇子上方的传送锚点转身上楼梯，一直走到尽头时":
    "When turning around at the Teleport Waypoint above the town and climbing the stairs to the top",
  到达达利亚家门口时: "When reaching Tartaglia's front door",
  "蒙德城·猎鹿人（莎拉）购买": "Bought from Sara (Good Hunter, Mondstadt City)",
  "璃月港·万民堂（卯师傅）购买": "Bought from Chef Mao (Wanmin Restaurant, Liyue Harbor)",
  "蒙德城·天使的馈赠（查尔斯）购买": "Bought from Charles (Angel's Share, Mondstadt City)",
  "璃月港·琉璃亭（璃彩）购买": "Bought from Licai (Liuli Pavilion, Liyue Harbor)",
  "璃月港·新月轩（月疏）购买": "Bought from Yueshu (Xinyue Kiosk, Liyue Harbor)",
  "璃月港·不卜庐（阿桂）购买": "Bought from Herbalist Gui (Bubu Pharmacy, Liyue Harbor)",
  "轻策庄（小白）购买": "Bought from Ms. Bai (Qingce Village)",
  "望舒客栈（菲尔戈黛特）购买": "Bought from Verr Goldet (Wangshu Inn)",
  "离岛（凉子）购买": "Bought from Ryouko (Ritou)",
  "稻妻城·志村屋（志村勘兵卫）购买": "Bought from Shimura Kanbei (Shimura's, Inazuma City)",
  "稻妻城·木南料亭（木南杏奈）购买":
    "Bought from Kiminami Anna (Kiminami Restaurant, Inazuma City)",
  "须弥城·兰巴德酒馆（兰巴德）购买": "Bought from Lambad (Lambad's Tavern, Sumeru City)",
  "奥摩斯港（贾汉吉尔）购买": "Bought from Jahangir (Port Ormos)",
  "须弥城·普斯帕咖啡馆（恩忒卡）购买": "Bought from Enteka (Puspa Café, Sumeru City)",
  "阿如村（阿扎莱）购买": "Bought from Azalai (Aaru Village)",
  "枫丹廷·德波大饭店（桑格内蒂）购买": "Bought from Sanguinetti (Hotel Debord, Court of Fontaine)",
  "枫丹廷·瓦萨里回廊（路易）购买": "Bought from Louis (Vasari Passage, Court of Fontaine)",
  "枫丹廷·露泽咖啡厅（阿鲁埃）购买": "Bought from Arouet (Café Lutece, Court of Fontaine)",
  "梅洛彼得堡·特许食堂（韦尔赛）购买":
    "Bought from Wolsey (Coupon Cafeteria, Fortress of Meropide)",
  "遗珑埠·连芳茶点（连芳）购买": "Bought from Lianfang (Lianfang Dim Sum, Yilong Wharf)",
  "圣火竞技场·扎坎小吃摊（夏安卡）购买":
    "Bought from Chanca (Zakan's Street Bites, Stadium of the Sacred Flame)",
  "圣火竞技场（西帕克）购买": "Bought from Cipac (Stadium of the Sacred Flame)",
  "那夏镇·「斯佩兰扎」（卡嘉）购买": "Bought from Katya (Speranza, Nasha Town)",
  "那夏镇（林布）购买": "Bought from Limppu (Nasha Town)",
  "那夏镇·「旗舰」（德米安）购买": "Bought from Demyan (The Flagship, Nasha Town)",
  "至冬堡·老庭院餐厅（布图琳娜）购买": "Bought from Buturlina (Podvorye Restaurant, Snezhnograd)",
  "至冬堡·炉灰区「格瓦斯尼克」（齐良诺夫）购买":
    "Bought from Zyryanov (Kvasnik, Zolnyy, Snezhnograd)",
  "曙光车站·曙光餐厅（杜斯塔娅）购买": "Bought from Tolstaya (Restaurant Zorya, Rankova Zorya)",
  "新基捷城·「熔炉石窖」（莎别夏）购买": "Bought from Sapieha (The Cellar Forge, Novokitezhgrad)",
  "活动「杯中遥吟之歌」期间向格奥尔格购买（2022年10月17日截止）":
    'Bought from Georg during the event "Of Ballads and Brews" (until Oct 17, 2022)',
  "魔神任务「留云」中获得；也可在璃月的宝箱中获得":
    'Obtained during the Archon Quest "Custodian of Clouds"; also from chests in Liyue',
  璃月的精致的宝箱随机获得: "Random drop from Exquisite Chests in Liyue",
  "安饶之野：完成伦图的挑战后与他对话获得":
    "Talk to Runtuma after completing his challenge (Atocpan)",
  "完成世界任务「厨子的诉说」获得": 'Reward from the World Quest "The Chef\'s Tale"',
  风龙废墟中央高塔顶部附近的宝箱获得:
    "From a chest near the top of the central tower in Stormterror's Lair",
  "完成世界任务「啊，新鲜的肉！」获得": 'Reward from the World Quest "Ah, Fresh Meat!"',
  "活动「异乡食记」奖励（2021年4月1日截止）":
    'Reward from the event "Outland Gastronomy" (until Apr 1, 2021)',
  在望舒客栈的厨房调查获得: "Investigate a spot in the Wangshu Inn kitchen",
  "魔神任务「留云」中获得": 'Obtained during the Archon Quest "Custodian of Clouds"',
  "世界任务「秘谷侠隐」中获得": 'Obtained during the World Quest "Shrouded Vale, Hidden Hero"',
  "世界任务「宫廷女仆的自我修养」中获得":
    'Obtained during the World Quest "Palace Maid\'s Discipline"',
  "完成游逸旅闻「嘉明·好好味」获得": 'Reward from the Anecdote "Gaming: Yummy!"',
  "世界任务「将夜晚放还于夜晚」中，雷格巴旁的宝箱获得":
    'From the chest beside Legba during the World Quest "To the Night, What is the Night\'s"',
  纳塔的普通的宝箱获得: "From a Common Chest in Natlan",
  "沃陆之邦：与加莫莉对话获得": "Talk to Camotli (Collective of Plenty)",
  蓝珀湖的精致的宝箱获得: "From an Exquisite Chest in Blue Amber Lake (Nod-Krai)",
  永凝冻土的精致的宝箱获得: "From an Exquisite Chest in Everfrozen Earth (Snezhnaya)",
  古兽冰原的精致的宝箱获得: "From an Exquisite Chest in Volkodlak Tundra (Snezhnaya)",
  "特普洛绿洲：完成世界任务「酒瓶里的乌云」后与米提亚对话获得":
    'Talk to Mitya at Teplo Oasis after the World Quest "Dark Clouds in a Wine Bottle"',
  "通关秘境「鹰之门」获得（需冒险等阶 21）":
    'Clear the Domain "Eagle\'s Gate" (Adventure Rank 21+)',
  "风龙废墟的珍贵的宝箱获得；或传说任务「他乡之食」中获得":
    'From a Precious Chest in Stormterror\'s Lair, or during the Story Quest "Food From Afar"',
  "通关秘境「北风之狼的庙宇」获得（需冒险等阶 15）":
    'Clear the Domain "Temple of the Wolf" (Adventure Rank 15+)',
  "望风角：与芬德对话获得": "Talk to Vind (Stormbearer Point)",
  "传说任务「实验之二，世界」中获得":
    'Obtained during the Story Quest "The Second Experiment: The World"',
  风息山完成限时挑战后的精致的宝箱获得:
    "From an Exquisite Chest after a time trial challenge on Windrest Peak",
  "喜茶联动：游戏邮件全服发放（2023年9月27日截止）":
    "HEYTEA collab: in-game mail to all players (until Sep 27, 2023)",
  "活动「有朋自远方来」任务「有朋自远方来·其一」奖励（2024年3月4日截止）":
    'Reward from the "Receiver of Friends From Afar" event quest "Receiver of Friends From Afar: Part I" (until Mar 4, 2024)',
  "活动「有朋自远方来」任务「有朋自远方来·其二」奖励（2024年3月4日截止）":
    'Reward from the "Receiver of Friends From Afar" event quest "Receiver of Friends From Afar: Part II" (until Mar 4, 2024)',
  "活动「有朋自远方来」任务「有朋自远方来·其三」奖励（2024年3月4日截止）":
    'Reward from the "Receiver of Friends From Afar" event quest "Receiver of Friends From Afar: Part III" (until Mar 4, 2024)',
  "活动「有朋自远方来」任务「有朋自远方来·其四」奖励（2024年3月4日截止）":
    'Reward from the "Receiver of Friends From Afar" event quest "Receiver of Friends From Afar: Part IV" (until Mar 4, 2024)',
  "世界任务「仙山有茗，名以翘英」中获得":
    'Obtained during the World Quest "Qiaoying of the Sacred Mountain"',
  "完成世界任务「执望三千里」获得":
    'Reward from the World Quest "Gazing Three Thousand Miles Away"',
  "传说任务「愿与君同」中获得": 'Obtained during the Story Quest "With You"',
  "活动「韶光抚月」任务「机关烹饪之法·之二」奖励（2021年10月11日截止）":
    'Reward from the "Moonlight Merriment" event quest "Contraption-Contrived Cooking Course: Part II" (until Oct 11, 2021)',
  "活动「韶光抚月」任务「机关烹饪之法·之三」奖励（2021年10月11日截止）":
    'Reward from the "Moonlight Merriment" event quest "Contraption-Contrived Cooking Course: Part III" (until Oct 11, 2021)',
  "活动「韶光抚月」任务「机关烹饪之法·之一」奖励（2021年10月11日截止）":
    'Reward from the "Moonlight Merriment" event quest "Contraption-Contrived Cooking Course: Part I" (until Oct 11, 2021)',
  "完成世界任务「寝子是只猫·神社食谱」获得":
    'Reward from the World Quest "Neko Is a Cat: Shrine Recipe"',
  "活动「堇庭华彩」任务「关于拯救狸猫合影板这件事」奖励（2022年4月25日截止）":
    'Reward from the "Hues of the Violet Garden" event quest "About That Time We Saved the Tanuki Photo Board" (until Apr 25, 2022)',
  "寿司郎联动兑换码（2024年，国际服）；游戏邮件全服发放（2025年2月12日截止）":
    "Sushiro collab code (2024, global servers); in-game mail to all players (until Feb 12, 2025)",
  "必胜客联动：游戏邮件全服发放（2022年9月28日截止）":
    "Pizza Hut collab: in-game mail to all players (until Sep 28, 2022)",
  "必胜客联动：游戏邮件全服发放（2023年4月12日截止）":
    "Pizza Hut collab: in-game mail to all players (until Apr 12, 2023)",
  "海沫村：为瑟琳庆祝生日后获得": "Reward after celebrating Serene's birthday (Merusea Village)",
  "涌流地：击败敌人后的精致的宝箱获得":
    "From an Exquisite Chest after defeating enemies in Toyac Springs (Natlan)",
  "圣火竞技场·扎坎小吃摊：与夏安卡对话获得":
    "Talk to Chanca (Zakan's Street Bites, Stadium of the Sacred Flame)",
  "坚岩隘谷：击败敌人后的精致的宝箱获得":
    "From an Exquisite Chest after defeating enemies in Tequemecan Valley (Natlan)",
  "坚岩隘谷：瞭望塔顶上的精致的宝箱获得":
    "From an Exquisite Chest on top of a watchtower in Tequemecan Valley (Natlan)",
  "踞石山：瞭望塔顶上的精致的宝箱获得":
    "From an Exquisite Chest on top of a watchtower on Coatepec Mountain (Natlan)",
  "万火之瓯：击败敌人后的精致的宝箱获得":
    "From an Exquisite Chest after defeating enemies in the Basin of Unnumbered Flames (Natlan)",
  "奥奇卡纳塔：完成限时挑战后的精致的宝箱获得":
    "From an Exquisite Chest after a time trial challenge in Ochkanatlan (Natlan)",
  纳塔的精致的宝箱获得: "From an Exquisite Chest in Natlan",
  "在「沃陆之邦」操作果饮机器获得": "Use the juice machine at the Collective of Plenty (Natlan)",
  "传说任务「收幕！将夏夜染作缤纷！」中获得":
    'Obtained during the Story Quest "A Curtain Call for a Colorful Summer Night!"',
  "浪浪湾：完成哈雅库的送餐挑战获得": "Complete Hayaq's food delivery challenge (Wavey Bay)",
  "悠悠集市：先后与拉威亚、特乌兹特利对话获得":
    "Talk to Lawaia, then Teuciztli (Easybreeze Market)",
  "完成游逸旅闻「伊涅芙·事关蛋卷」获得": 'Reward from the Anecdote "Ineffa: A Matter of Krumkakes"',
  霜月之坊的精致的宝箱获得: "From an Exquisite Chest in Frostmoon Enclave (Nod-Krai)",
  挪德卡莱的精致的宝箱获得: "From an Exquisite Chest in Nod-Krai",
  "虚海望：交给别蕾娜18个新鲜的黑麦后的精致的宝箱获得":
    "From an Exquisite Chest after giving Beryna 18 Fresh Rye at Voidsea Outlook (Nod-Krai)",
  "虚海望：交给别蕾娜18个新鲜的黑麦获得": "Give Beryna 18 Fresh Rye at Voidsea Outlook (Nod-Krai)",
  白桦雪葬地入口处的精致的宝箱获得:
    "From an Exquisite Chest at the entrance of White Birch Snowgrave",
  至冬的精致的宝箱获得: "From an Exquisite Chest in Snezhnaya",
  新基捷城的精致的宝箱获得: "From an Exquisite Chest in Novokitezhgrad",
  "新基捷城市区：完成弗拉斯特的挑战后的第二个奖励宝箱获得":
    "From the second reward chest of Vlast's challenge (Downtown Novokitezhgrad)",
  "肯德基联动：游戏邮件全服发放（2024年8月28日截止）":
    "KFC collab: in-game mail to all players (until Aug 28, 2024)",
  "网页活动「提瓦特心意速递」奖励（2024年10月7日截止，无其他途径）":
    'Reward from the web event "Teyvat\'s Special Delivery" (until Oct 7, 2024; no other source)',
  "瑞幸咖啡联动：游戏邮件全服发放（2027年1月20日截止）；或瑞幸 App 抽奖获得":
    "Luckin Coffee collab: in-game mail to all players (until Jan 20, 2027), or the prize draw in the Luckin app",
  "脉动联动：游戏邮件全服发放（2026年1月14日截止）":
    "Mizone collab: in-game mail to all players (until Jan 14, 2026)",
  "肯德基联动：游戏邮件全服发放；或国服联动兑换码所得「乔装晚宴的邀请函」（均于2025年7月30日截止）":
    "KFC collab: in-game mail to all players, or the Masked Ball Invitation Letter from a collab code on Chinese servers (both until Jul 30, 2025)",
  "传说任务「料理对决」中获得": 'Obtained during the Story Quest "Cooking Showdown"',
  "传说任务「向蒙德进发」中获得": 'Obtained during the Story Quest "To Mondstadt"',
  "活动「彩鹞栉春风」奖励（2024年2月26日截止）":
    'Reward from the event "Vibrant Harriers Aloft in Spring Breeze" (until Feb 26, 2024)',
  "活动「春曦画桃符」任务「璃月港佳节兴，八奇现瘴疠隐」奖励（2025年2月9日截止）":
    'Reward from the "Springtime Charms" event quest "Liyue Celebrates and Eight Adepts Face a Hidden Calamity" (until Feb 9, 2025)',
  "完成「奔霄颂玉轮」第三幕「在人间」获得":
    'Complete "The Realm of People" (Act III of "A Lanternlit Ode to the Silver Moon")',
  "活动「银翎溯月，玄鸟结璘」任务「超越时空的料理」奖励（2026年10月12日截止）":
    'Reward from the "Silverwing in Pursuit of the Moon" event quest "A Taste Beyond Time" (until Oct 12, 2026)',
  "活动「韶光抚月」任务中获得（2021年10月11日截止）":
    'Obtained in an event quest of "Moonlight Merriment" (until Oct 11, 2021)',
  "活动「飞彩镌流年」奖励（2022年2月12日截止）":
    'Reward from the event "Fleeting Colors in Flight" (until Feb 12, 2022)',
  "活动「蔷薇与铳枪」任务奖励（2024年1月8日截止）":
    'Reward from an event quest in "Roses and Muskets" (until Jan 8, 2024)',
  "活动「和旋舞剧」奖励（2025年5月26日截止）":
    'Reward from the event "Whirling Waltz" (until May 26, 2025)',
  "「回声之子」部族声望达到 2 级获得":
    "Reward for reaching Tribe Reputation Lv. 2 (Children of Echoes)",
  "「流泉之众」部族声望达到 2 级获得":
    "Reward for reaching Tribe Reputation Lv. 2 (People of the Springs)",
  "「悬木人」部族声望达到 2 级获得":
    "Reward for reaching Tribe Reputation Lv. 2 (Scions of the Canopy)",
  "「烟谜主」部族声望达到 2 级获得":
    "Reward for reaching Tribe Reputation Lv. 2 (Masters of the Night-Wind)",
  "「花羽会」部族声望达到 2 级获得":
    "Reward for reaching Tribe Reputation Lv. 2 (Flower-Feather Clan)",
  "「沃陆之邦」部族声望达到 2 级获得":
    "Reward for reaching Tribe Reputation Lv. 2 (Collective of Plenty)",
  "悠悠集市：「七色悠悠像」全部上色后的华丽的宝箱获得":
    "From a Luxurious Chest at Easybreeze Market after fully coloring the Seven-Colored Statue",
  "美国麦当劳联动兑换码（国际服，2024年10月29日截止）":
    "McDonald's (US) collab code, global servers (until Oct 29, 2024)",
  "日本麦当劳联动（国际服，2026年12月8日截止）":
    "McDonald's Japan collab, global servers (until Dec 8, 2026)",
  "多邻国联动兑换码（国际服，2026年1月31日截止）":
    "Duolingo collab code, global servers (until Jan 31, 2026)",
  "日本芭斯罗缤联动兑换码（国际服，2026年12月6日截止）":
    "Baskin Robbins Japan collab code, global servers (until Dec 6, 2026)",
  庆云顶上空浮岛的华丽的宝箱获得:
    "From a Luxurious Chest on the floating island above Qingyun Peak",
  "纳塔六个部族的部族声望均达到 4 级获得":
    "Reward for reaching Tribe Reputation Lv. 4 with all six tribes of Natlan",
}

/**
 * The talents most worth raising first, for the characters the game's table
 * (AvatarRecommendDataExcelConfigData, every character since 5.7) leaves out. Checked on 2026-11-22
 * against 13 guides (BWIKI, HoYoWiki, Game8 and GameWith in English and Japanese, KeqingMains, Icy
 * Veins, the Genshin Impact Helper Team and Chinese guide roundups): the majority's order, the
 * Chinese guides' where at least three of them disagree with the others, and for Qiqi and Hu Tao the
 * game's in-game recommendation, which the server sends one character at a time.
 */
export const talentOrders: Record<string, ("auto" | "skill" | "burst")[]> = {
  KamisatoAyaka: ["burst", "auto", "skill"],
  Jean: ["burst", "skill", "auto"],
  Lisa: ["burst", "skill", "auto"],
  Barbara: ["skill", "burst", "auto"],
  Kaeya: ["burst", "skill", "auto"],
  Diluc: ["auto", "skill", "burst"],
  Razor: ["auto", "burst", "skill"],
  Amber: ["burst", "auto", "skill"],
  Venti: ["burst", "skill", "auto"],
  Xiangling: ["burst", "skill", "auto"],
  Beidou: ["burst", "skill", "auto"],
  Xingqiu: ["burst", "skill", "auto"],
  Xiao: ["auto", "burst", "skill"],
  Ningguang: ["auto", "burst", "skill"],
  Klee: ["auto", "burst", "skill"],
  Zhongli: ["skill", "burst", "auto"],
  Fischl: ["skill", "burst", "auto"],
  Bennett: ["burst", "skill", "auto"],
  Tartaglia: ["skill", "burst", "auto"],
  Noelle: ["auto", "burst", "skill"],
  Qiqi: ["skill", "burst", "auto"],
  Chongyun: ["burst", "skill", "auto"],
  Ganyu: ["auto", "burst", "skill"],
  Albedo: ["skill", "burst", "auto"],
  Diona: ["skill", "burst", "auto"],
  Mona: ["burst", "skill", "auto"],
  Keqing: ["auto", "burst", "skill"],
  Sucrose: ["skill", "burst", "auto"],
  Xinyan: ["auto", "burst", "skill"],
  Rosaria: ["burst", "skill", "auto"],
  HuTao: ["skill", "auto", "burst"],
  KaedeharaKazuha: ["burst", "skill", "auto"],
  Yanfei: ["auto", "burst", "skill"],
  Yoimiya: ["auto", "skill", "burst"],
  Thoma: ["skill", "burst", "auto"],
  Eula: ["burst", "auto", "skill"],
  RaidenShogun: ["burst", "skill", "auto"],
  Sayu: ["burst", "skill", "auto"],
  SangonomiyaKokomi: ["skill", "burst", "auto"],
  Gorou: ["skill", "burst", "auto"],
  KujouSara: ["skill", "burst", "auto"],
  AratakiItto: ["auto", "burst", "skill"],
  YaeMiko: ["skill", "burst", "auto"],
  ShikanoinHeizou: ["skill", "burst", "auto"],
  Yelan: ["burst", "skill", "auto"],
  Kirara: ["skill", "burst", "auto"],
  Aloy: ["burst", "skill", "auto"],
  Shenhe: ["skill", "burst", "auto"],
  YunJin: ["burst", "skill", "auto"],
  KukiShinobu: ["skill", "burst", "auto"],
  KamisatoAyato: ["skill", "burst", "auto"],
  Collei: ["burst", "skill", "auto"],
  Dori: ["burst", "skill", "auto"],
  Tighnari: ["auto", "burst", "skill"],
  Nilou: ["skill", "burst", "auto"],
  Cyno: ["burst", "skill", "auto"],
  Candace: ["burst", "skill", "auto"],
  Nahida: ["skill", "burst", "auto"],
  Layla: ["skill", "burst", "auto"],
  Wanderer: ["auto", "skill", "burst"],
  Faruzan: ["burst", "skill", "auto"],
  Yaoyao: ["skill", "burst", "auto"],
  Alhaitham: ["skill", "auto", "burst"],
  Dehya: ["skill", "burst", "auto"],
  Mika: ["skill", "burst", "auto"],
  Kaveh: ["burst", "skill", "auto"],
  Baizhu: ["burst", "skill", "auto"],
  Lynette: ["burst", "skill", "auto"],
  Lyney: ["auto", "burst", "skill"],
  Freminet: ["skill", "auto", "burst"],
  Wriothesley: ["auto", "skill", "burst"],
  Neuvillette: ["auto", "burst", "skill"],
  Charlotte: ["burst", "skill", "auto"],
  Furina: ["burst", "skill", "auto"],
  Chevreuse: ["skill", "burst", "auto"],
  Navia: ["skill", "auto", "burst"],
  Gaming: ["skill", "burst", "auto"],
  Xianyun: ["burst", "skill", "auto"],
  Chiori: ["skill", "burst", "auto"],
  Sigewinne: ["skill", "burst", "auto"],
  Arlecchino: ["auto", "burst", "skill"],
  Sethos: ["auto", "burst", "skill"],
  Clorinde: ["skill", "burst", "auto"],
  Emilie: ["skill", "burst", "auto"],
  Kachina: ["skill", "burst", "auto"],
  Kinich: ["skill", "burst", "auto"],
  Mualani: ["skill", "burst", "auto"],
  Xilonen: ["skill", "burst", "auto"],
  Chasca: ["skill", "burst", "auto"],
  Ororon: ["burst", "skill", "auto"],
  Mavuika: ["burst", "skill", "auto"],
  Citlali: ["skill", "burst", "auto"],
  LanYan: ["skill", "burst", "auto"],
  YumemizukiMizuki: ["skill", "burst", "auto"],
  Iansan: ["burst", "skill", "auto"],
  Varesa: ["auto", "burst", "skill"],
  Escoffier: ["skill", "burst", "auto"],
  Ifa: ["skill", "burst", "auto"],
  TravelerPyro: ["skill", "burst", "auto"],
  TravelerHydro: ["skill", "burst", "auto"],
  TravelerAnemo: ["skill", "burst", "auto"],
  TravelerGeo: ["skill", "burst", "auto"],
  TravelerElectro: ["burst", "skill", "auto"],
  TravelerDendro: ["burst", "skill", "auto"],
}

/**
 * The five-star characters and weapons of the standard wish, by Chinese name. Written by hand: the
 * game's data has no wish pools. The wishes page shows these as "in the standard wish" in the
 * banner history.
 */
export const standardFiveStars = [
  "迪卢克",
  "琴",
  "莫娜",
  "七七",
  "刻晴",
  "提纳里",
  "迪希雅",
  "梦见月瑞希",
  "风鹰剑",
  "天空之刃",
  "天空之傲",
  "狼的末路",
  "天空之脊",
  "和璞鸢",
  "天空之卷",
  "四风原典",
  "天空之翼",
  "阿莫斯之弓",
]
