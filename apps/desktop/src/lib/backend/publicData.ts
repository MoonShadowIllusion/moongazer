// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { listen } from "@tauri-apps/api/event"
import { call, isRecord, protocolError } from "@/lib/backend/shared"

export type Dataset = "spincrystals" | "characters" | "gear"
export type Locations = Record<string, readonly number[]>
export type CharacterGuide = { miyoushe_id: string | null; hoyolab_id: string | null }
export type Guides = Record<string, CharacterGuide>
/** The default gear builds by character key, for domain/gearPresets.ts to read. */
export type GearIndex = { version: string; updatedAt: string; presets: Record<string, unknown> }
type Index = { markers: Locations } | { guides: Guides } | { gear: GearIndex }

function validId(key: string) {
  return /^[1-9][0-9]*$/.test(key) && Number(key) <= 0xffffffff
}

function isTopic(id: unknown): id is string | null {
  return id === null || (typeof id === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(id))
}

export function parseIndex(kind: Dataset, input: unknown): Index | null {
  if (input === null) return null
  if (!isRecord(input)) throw protocolError("public index")
  if (kind === "spincrystals") {
    if (!isRecord(input.markers)) throw protocolError("map index")
    const markers: Locations = {}
    const seen = new Set<number>()
    for (const [key, values] of Object.entries(input.markers)) {
      if (!validId(key) || !Array.isArray(values) || values.length === 0) {
        throw protocolError("map entry")
      }
      const ids: number[] = []
      for (const value of values) {
        if (
          typeof value !== "number" ||
          !Number.isInteger(value) ||
          value <= (ids.at(-1) ?? 0) ||
          value > 0xffffffff ||
          seen.has(value)
        )
          throw protocolError("map ID")
        ids.push(value)
        seen.add(value)
      }
      markers[key] = ids
    }
    if (!seen.size) throw protocolError("empty map")
    return { markers }
  }
  if (kind === "gear") {
    const { version, updated_at: updatedAt, presets } = input
    if (typeof version !== "string" || typeof updatedAt !== "string" || !isRecord(presets)) {
      throw protocolError("gear index")
    }
    return { gear: { version, updatedAt, presets } }
  }
  if (!isRecord(input.guides)) throw protocolError("guide index")
  const guides: Guides = {}
  for (const [key, entry] of Object.entries(input.guides)) {
    if (!validId(key) || !isRecord(entry)) throw protocolError("guide entry")
    const { miyoushe_id, hoyolab_id } = entry
    if (!isTopic(miyoushe_id) || !isTopic(hoyolab_id) || !(miyoushe_id || hoyolab_id)) {
      throw protocolError("guide ID")
    }
    guides[key] = { miyoushe_id, hoyolab_id }
  }
  if (!Object.keys(guides).length) throw protocolError("empty guides")
  return { guides }
}

export async function publicIndex(kind: Dataset, refresh: boolean) {
  return parseIndex(kind, await call("public_index", { kind, refresh }))
}

export function onManifestCheck(check: () => void) {
  return listen("public-manifest-checked", check)
}

export async function openCharacterGuide(site: "miyoushe" | "hoyolab", id: string) {
  await call("open_character_guide", { site, id })
}
