// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { call, isOneOf, isRecord, protocolError } from "./shared"

const GRANT_STATES = ["outdated", "ready"] as const
export type ElevationGrant = { state: (typeof GRANT_STATES)[number]; protected: boolean }
/** Whether the app runs elevated, which the in-game actions need, and the grant that starts it so. */
export type Elevation = { elevated: boolean; available: boolean; grant: ElevationGrant | null }

function parseGrant(value: unknown): ElevationGrant | null {
  if (value === null) return null
  if (isRecord(value) && isOneOf(GRANT_STATES, value.state) && typeof value.protected === "boolean")
    return { state: value.state, protected: value.protected }
  throw protocolError("elevation grant")
}

export function parseElevation(value: unknown): Elevation {
  if (
    isRecord(value) &&
    typeof value.elevated === "boolean" &&
    typeof value.available === "boolean"
  )
    return {
      elevated: value.elevated,
      available: value.available,
      grant: parseGrant(value.grant),
    }
  throw protocolError("elevation")
}

export async function getElevation() {
  return parseElevation(await call("elevation_status"))
}

/** Either way Windows asks the user first, unless the app runs elevated; on restarts the app elevated. */
export async function setElevationGrant(on: boolean) {
  await call("set_elevation_grant", { on })
}

/** Restarts the app elevated, which then opens `page` (a location hash). */
export async function restartElevated(page: string) {
  await call("restart_elevated", { page })
}

/** The page an elevated restart was asked to open, once. */
export async function takeResumePage() {
  const page = await call("take_resume_page")
  if (page === null || typeof page === "string") return page
  throw protocolError("resume page")
}
