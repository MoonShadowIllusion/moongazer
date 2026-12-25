// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { TRAVELER_ELEMENTS } from "./builds.ts"
import { download, downloadIfPresent } from "./download.ts"
import { twinName } from "./manual.ts"
import { record } from "./tables.ts"

type Pin = { repo: string; commit: string }

const DIR = "resources/meta-gs"
const WEAPON_TYPES = ["sword", "claymore", "polearm", "bow", "catalyst"]
const TRAVELER_ID = 20000000
/** The names a rule file can export that the damage engine reads. */
const RULE_EXPORTS = ["details", "buffs", "defDmgIdx", "defDmgKey", "defParams"]
/**
 * What the rule files import, as far as they use it. Anything else they import fails the run: the
 * files are code that runs in the app, so what they reach for is looked at first.
 */
const HELPERS = `const Format = { percent: (n, d = 2) => (n * 100).toFixed(d) + "%" }
const lodash = { forEach: (list, each) => list.forEach(each) }
`
const IMPORTS = /^import (?:lodash from 'lodash'|\{ Format \} from '#miao')\s*$/gm

/**
 * miao-plugin's damage rules (its calc.js files, MIT) as one TypeScript module: for each
 * character by GOOD key what its hits, heals and shields are worked out by with its talents'
 * numbers, and what weapons and artifact sets add in battle. The files are code, not tables, so
 * they are taken as they are, each in a function of its own. `ids` and the names say which GOOD
 * keys they are for. `titles` are each
 * character's entries', apart from those put together at run time.
 */
export async function buildDamageRules(
  { repo, commit }: Pin,
  ids: Map<string, number>,
  names: { weapons: Map<string, string>; artifactSets: Map<string, string> },
): Promise<{ source: string; titles: Map<string, string[]> }> {
  const index = record(
    JSON.parse(await download(repo, commit, `${DIR}/character/data.json`)),
    "character/data.json",
  )
  const keys = new Map([...ids].map(([key, id]) => [id, key]))
  /** Each character's GOOD key, its folder of rules and its folder of numbers. */
  const wanted = Object.values(index).flatMap(entry => {
    const { id, name, elem } = record(entry, "character")
    const dir = `${DIR}/character/${name}`
    if (id === TRAVELER_ID) {
      return Object.values(TRAVELER_ELEMENTS).map(element => ({
        key: `Traveler${element}`,
        // Some weapons' rules look for a twin by name.
        name: twinName,
        element: element.toLowerCase(),
        dir: `${dir}/${element.toLowerCase()}`,
      }))
    }
    const key = typeof id === "number" ? keys.get(id) : undefined
    return key ? [{ key, name: String(name), element: String(elem), dir }] : []
  })
  const characters = await Promise.all(
    wanted.map(async ({ key, name, element, dir }) => {
      const code = await downloadIfPresent(repo, commit, `${dir}/calc.js`)
      if (code === undefined) return undefined
      const data = record(
        JSON.parse(await download(repo, commit, `${dir}/data.json`)),
        `${dir}/data.json`,
      )
      const talents = Object.fromEntries(
        Object.entries(record(data.talentData, `${dir} talentData`)).filter(([talent]) =>
          ["a", "e", "q"].includes(talent),
        ),
      )
      return {
        key,
        titles: titlesOf(code),
        code: `  ${key}: { ...${JSON.stringify({ name, element, weaponType: data.weapon, talents, stateful: /^(?:let|var) /m.test(code) })}, ...${wrapped(code, dir)} },`,
      }
    }),
  )
  const found = characters.filter(each => each !== undefined)
  const weapons = await Promise.all(
    WEAPON_TYPES.map(async type => {
      const path = `${DIR}/weapon/${type}/calc.js`
      return wrapped(await download(repo, commit, path), path)
    }),
  )
  const sets = `${DIR}/artifact/calc.js`
  const source = `// @ts-nocheck
// SPDX-License-Identifier: MIT
// Copyright (c) 2023 Yoimiya
// Generated from the calc.js files of https://github.com/${repo} at ${commit}.
// See THIRD_PARTY_NOTICES.md.

${HELPERS}
export const characters: Record<string, unknown> = {
${found.map(each => each.code).join("\n")}
}

export const weapons: unknown[] = [
${weapons.join(",\n")}
]

export const artifactSets: unknown = ${wrapped(await download(repo, commit, sets), sets)}

/** miao-plugin's names by GOOD key. */
export const weaponNames: Record<string, string> = ${JSON.stringify(Object.fromEntries(names.weapons))}
export const setNames: Record<string, string> = ${JSON.stringify(Object.fromEntries(names.artifactSets))}
`
  return { source, titles: new Map(found.map(({ key, titles }) => [key, titles])) }
}

function titlesOf(code: string) {
  const details = /^export const details = [\s\S]*?(?=^export |(?![\s\S]))/m.exec(code)?.[0] ?? ""
  return [...details.matchAll(/\btitle: (['"`])(.*?)\1/g)]
    .map(match => match[2] ?? "")
    .filter(title => !title.includes("${"))
}

/** A rule file as an expression: its default export, or an object of the exports the engine reads. */
function wrapped(code: string, path: string) {
  const body = code.replace(IMPORTS, "")
  if (/^\s*import\b/m.test(body)) throw new Error(`${path} imports something new`)
  const exported = [...body.matchAll(/^export (?:const|let) (\w+)/gm)].map(match => match[1] ?? "")
  const plain = body
    .replace(/^export default function\b/gm, "const main = function")
    .replace(/^export default /gm, "const main = ")
    .replace(/^export (?=const |let )/gm, "")
  if (/^\s*export\b/m.test(plain)) throw new Error(`${path} exports in a new way`)
  const result = /^const main = /m.test(plain)
    ? "main"
    : `{ ${exported.filter(name => RULE_EXPORTS.includes(name)).join(", ")} }`
  return `(() => {\n${plain}\nreturn ${result}\n})()`
}
