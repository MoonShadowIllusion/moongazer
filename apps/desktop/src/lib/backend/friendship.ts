// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { call, isNumber, isRecord, protocolError } from "@/lib/backend/shared"

/** One kept export's characters below friendship 10: level and EXP into it, by key. */
export type FriendshipRow = {
  id: number
  takenAt: number
  characters: Record<string, [number, number]>
}

function isPair(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && value.every(isNumber)
}

function isRow(value: unknown): value is FriendshipRow {
  return (
    isRecord(value) &&
    isNumber(value.id) &&
    isNumber(value.takenAt) &&
    isRecord(value.characters) &&
    Object.values(value.characters).every(isPair)
  )
}

/**
 * The friendship below 10 in the kept exports of the snapshots `ids`, oldest first; exports
 * with none are left out.
 */
export async function getFriendshipHistory(ids: readonly number[]): Promise<FriendshipRow[]> {
  const value = await call("friendship_history", { ids })
  if (Array.isArray(value) && value.every(isRow)) return value
  throw protocolError("friendship history")
}
