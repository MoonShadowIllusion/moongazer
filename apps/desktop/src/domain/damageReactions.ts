// SPDX-License-Identifier: MIT
// Copyright (c) 2023 Yoimiya
// Changes copyright (c) 2026 Capybara_sea
// Modified from models/dmg/DmgCalcMeta.js and models/dmg/DmgMastery.js of
// https://github.com/yoimiya-kokomi/miao-plugin at e7fa3fef6d102775e63d7824dfdaf0fef70ebe91.
// See THIRD_PARTY_NOTICES.md.

/** The numbers reactions are worked out by. */

/** The reactions: how much Elemental Mastery adds to one, its base multiplier, and its names. */
type Reaction = {
  mastery: readonly [factor: number, half: number]
  base: (from: { element: string; talent: string; params: Params }) => number
  title: string
}
export type Params = Record<string, unknown>
const AMPLIFY = [25 / 9, 1400] as const
const TRANSFORM = [16, 2000] as const
const CATALYZE = [5, 1200] as const
const CRYSTALLIZE = [40 / 9, 1400] as const
const LUNAR = [6, 2000] as const
/** Stellar-Conduct's multiplier by how many stacks it has. */
const CONDUCT = [1, 1.45, 1.5, 1.55, 1.6, 1.65, 1.7, 1.75, 1.8, 1.85, 1.9, 1.95, 2]
const own = (talent: string, alone: number, hit: number) => (talent === "fy" ? alone : hit)
export const REACTIONS = {
  vaporize: {
    mastery: AMPLIFY,
    base: ({ element }) => (element === "\u6c34" ? 2 : 1.5),
    title: "\u84b8\u53d1",
  },
  melt: {
    mastery: AMPLIFY,
    base: ({ element }) => (element === "\u706b" ? 2 : 1.5),
    title: "\u878d\u5316",
  },
  crystallize: { mastery: CRYSTALLIZE, base: () => 1, title: "\u7ed3\u6676" },
  burning: { mastery: TRANSFORM, base: () => 1, title: "\u71c3\u70e7" },
  superConduct: { mastery: TRANSFORM, base: () => 6, title: "\u8d85\u5bfc" },
  swirl: { mastery: TRANSFORM, base: () => 2.4, title: "\u6269\u6563" },
  electroCharged: { mastery: TRANSFORM, base: () => 8, title: "\u611f\u7535" },
  shatter: { mastery: TRANSFORM, base: () => 12, title: "\u788e\u51b0" },
  overloaded: { mastery: TRANSFORM, base: () => 11, title: "\u8d85\u8f7d" },
  bloom: { mastery: TRANSFORM, base: () => 8, title: "\u7efd\u653e" },
  burgeon: { mastery: TRANSFORM, base: () => 12, title: "\u70c8\u7efd\u653e" },
  hyperBloom: { mastery: TRANSFORM, base: () => 12, title: "\u8d85\u7efd\u653e" },
  aggravate: { mastery: CATALYZE, base: () => 4.6, title: "\u8d85\u6fc0\u5316" },
  spread: { mastery: CATALYZE, base: () => 5, title: "\u8513\u6fc0\u5316" },
  lunarBloom: { mastery: LUNAR, base: () => 1, title: "\u6708\u7efd\u653e" },
  lunarCharged: {
    mastery: LUNAR,
    base: ({ talent }) => own(talent, 7.2, 3),
    title: "\u6708\u611f\u7535",
  },
  lunarCrystallize: {
    mastery: LUNAR,
    base: ({ talent }) => own(talent, 3.84, 1.6),
    title: "\u6708\u7ed3\u6676",
  },
  stellarConduct: {
    mastery: LUNAR,
    base: ({ params }) => CONDUCT[Number(params.stellarConductCount ?? 12)] ?? 1,
    title: "\u661f\u8d85\u5bfc",
  },
  stellarSwirl: {
    mastery: LUNAR,
    base: ({ talent }) => own(talent, 3, 1),
    title: "\u661f\u6269\u6563",
  },
  stellarVortex: {
    mastery: LUNAR,
    base: ({ params }) => (Number(params.stellarVortexCount ?? 6) >= 3 ? 12 : 8),
    title: "\u661f\u8f89\u51b0\u65cb\uff08\u53cd\u5e94\u661f\u6269\u6563\u00b7\u51b0\uff09",
  },
} as const satisfies Record<string, Reaction>
export type ReactionKey = keyof typeof REACTIONS
const REACTION_KEYS = Object.keys(REACTIONS) as ReactionKey[]
/** By the names the rule files use. */
export const BY_TITLE = new Map(REACTION_KEYS.map(key => [REACTIONS[key].title as string, key]))
export const isReaction = (key: unknown): key is ReactionKey =>
  typeof key === "string" && Object.hasOwn(REACTIONS, key)

/** The value at a level; past 90, where only 95 and 100 exist, the last one below. */
export function byLevel(values: readonly number[], level: number) {
  const past = level >= 100 ? 91 : level >= 95 ? 90 : 89
  return values[level > 90 ? Math.min(past, values.length - 1) : Math.max(level, 1) - 1] ?? 0
}

/** What reactions are scaled by, at levels 1 to 90, 95 and 100. */
// biome-ignore format: a table
export const REACTION_BASE: readonly number[] = [
  4.291, 4.634, 4.976, 5.319, 5.661, 6.162, 6.66, 7.217, 7.842, 8.536,
  9.3, 10.165, 11.112, 12.141, 13.437, 14.77, 16.105, 17.431, 18.781, 20.146,
  21.528, 22.926, 24.311, 25.703, 27.102, 28.3, 29.526, 30.745, 32.432, 34.073,
  35.668, 37.257, 38.854, 40.456, 42.277, 44.13, 46.018, 47.927, 49.889, 51.846,
  53.85, 56.041, 58.376, 60.838, 64.016, 67.136, 70.382, 73.753, 77.267, 80.9,
  84.189, 87.633, 91.121, 94.655, 99.65, 104.1, 108.597, 113.238, 118.152, 123.221,
  128.392, 134.776, 141.378, 148.135, 156.111, 162.868, 169.874, 176.949, 184.168, 191.41,
  198.693, 206.169, 212.789, 219.436, 228.557, 236.687, 244.853, 252.806, 261.198, 269.361,
  277.499, 285.744, 294.092, 302.546, 313.459, 322.238, 331.371, 340.864, 351.274, 361.713,
  390.367, 418.522,
]

/** What a Crystallize shield absorbs, at levels 1 to 90. */
// biome-ignore format: a table
export const SHIELD_BASE: readonly number[] = [
  91.18, 98.71, 106.24, 113.76, 121.29, 128.82, 136.35, 143.88, 151.41, 158.94,
  169.99, 181.08, 192.19, 204.05, 215.94, 227.86, 247.69, 267.54, 287.43, 303.83,
  320.23, 336.63, 352.32, 368.01, 383.7, 394.43, 405.18, 415.95, 426.74, 437.54,
  450.6, 463.7, 476.85, 491.13, 502.55, 514.01, 531.41, 549.98, 568.58, 585,
  605.67, 626.39, 646.05, 665.76, 685.5, 700.84, 723.33, 745.87, 768.44, 786.79,
  809.54, 832.33, 855.16, 878.04, 899.48, 919.36, 946.04, 974.76, 1003.58, 1030.08,
  1056.64, 1085.25, 1113.92, 1149.26, 1178.06, 1200.22, 1227.66, 1257.24, 1284.92, 1314.75,
  1342.67, 1372.75, 1396.32, 1427.31, 1458.37, 1482.34, 1511.91, 1541.55, 1569.15, 1596.15,
  1622.42, 1648.07, 1666.38, 1684.68, 1702.98, 1726.1, 1754.67, 1785.87, 1817.14, 1851.06,
]
