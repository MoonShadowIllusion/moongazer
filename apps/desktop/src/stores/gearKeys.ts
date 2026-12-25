// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** What answers of the gear worker are for, as text, to tell whether they still hold. */

import { currentPresets, type GearData } from "@/domain/gear"
import type { Source } from "@/domain/gearTeam"

/**
 * By content, the default builds' too: a new snapshot often has the same pieces, and what a build
 * is called changes nothing.
 */
export const keyOf = (...parts: unknown[]) =>
  JSON.stringify([currentPresets().version, ...parts], (name, value) =>
    name === "name" ? undefined : value,
  )

export const sourceOf = ({ characters, weapons, artifacts, travelerGains }: Source): Source => ({
  characters,
  weapons,
  artifacts,
  travelerGains,
})

/** Anyone's pins count, and those kept as they are among them: a pinned piece is not for another. */
export const buildsKey = ({ builds, picked, weights, pins, kept }: GearData, character: string) =>
  keyOf(
    builds[character],
    picked[character],
    weights[character],
    Object.keys(pins).length > 0 && [pins, kept],
  )
