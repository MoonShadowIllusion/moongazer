// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { wielderKey } from "@/domain/builds"
import type { Character } from "@/domain/good"
import { plannableKeys } from "@/domain/planner"

/**
 * The characters of the game an account does not have, to rank ahead of getting them. Any Traveler
 * stands for them all, and the Manekins are not geared.
 */
export function unownedKeys(characters: readonly Pick<Character, "key">[]): string[] {
  const owned = new Set(characters.map(({ key }) => wielderKey(key)))
  return plannableKeys("character").filter(
    key => !key.startsWith("Manekin") && !owned.has(wielderKey(key)),
  )
}
