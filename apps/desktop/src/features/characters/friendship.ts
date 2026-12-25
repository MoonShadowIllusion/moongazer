// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useEffect, useMemo, useState } from "react"
import type { Account } from "@/domain/account"
import {
  daysToMaxFriendship,
  type FriendshipPoint,
  friendshipProgress,
  MAX_FRIENDSHIP,
} from "@/domain/friendship"
import { text } from "@/i18n"
import { isHead, toBackendError } from "@/lib/backend"
import { type FriendshipRow, getFriendshipHistory } from "@/lib/backend/friendship"
import { formatNumber } from "@/lib/format"
import { useCurrentSnapshot } from "@/stores/accountStore"

/** Past this many days the tip says only "more than a month": that far out the pace is a guess. */
export const MOST_DAYS_SHOWN = 30

/** The estimate of the days to 10: undefined while the older exports are read. */
type Estimate = { days?: number } | { error: string } | undefined

/** A character's friendship as the list and details show it. */
export type Friendship = {
  level: number
  /** Below 10, where the export has the EXP into the level. */
  progress?: { percent: number; left: number }
  estimate?: Estimate
}

type Read = { ids: string } & ({ rows: FriendshipRow[] } | { error: string })

/** The last read: the list and a character's details ask for the same exports. */
let last: { ids: string; rows: FriendshipRow[] } | undefined

/**
 * The friendship of each character of `account`, the shown snapshot's, with the days to 10 at
 * each one's pace in the account's kept exports older than it. Those are read only when some
 * character is below 10, and again when the account keeps a new export.
 */
export function useFriendships(account: Account): Map<string, Friendship> {
  const { snapshot, list } = useCurrentSnapshot()
  const at = snapshot?.takenAt ?? 0
  const growing = useMemo(
    () =>
      [...account.characterInfo.values()].some(
        info =>
          info.friendshipExp !== undefined && (info.friendship ?? MAX_FRIENDSHIP) < MAX_FRIENDSHIP,
      ),
    [account],
  )
  const ids = growing
    ? list
        .filter(s => !isHead(s) && s.hasRaw && s.takenAt < at)
        .map(s => s.id)
        .join(",")
    : ""
  const [read, setRead] = useState<Read>()

  useEffect(() => {
    if (ids === "" || last?.ids === ids) {
      setRead({ ids, rows: last?.ids === ids ? last.rows : [] })
      return
    }
    let active = true
    void getFriendshipHistory(ids.split(",").map(Number)).then(
      rows => {
        last = { ids, rows }
        if (active) setRead({ ids, rows })
      },
      error => {
        if (active) setRead({ ids, error: toBackendError(error).message })
      },
    )
    return () => {
      active = false
    }
  }, [ids])

  return useMemo(
    () => friendshipsOf(account.characterInfo, at, read?.ids === ids ? read : undefined),
    [account, read, ids, at],
  )
}

/**
 * Each character's friendship in `info`, read at `at`, with its estimate from `history`, the
 * older exports' rows; undefined while they are read.
 */
export function friendshipsOf(
  info: Account["characterInfo"],
  at: number,
  history: { rows: FriendshipRow[] } | { error: string } | undefined,
) {
  const points = new Map<string, FriendshipPoint[]>()
  for (const row of history && "rows" in history ? history.rows : []) {
    for (const [key, [level, exp]] of Object.entries(row.characters)) {
      const own = points.get(key) ?? []
      own.push({ at: row.takenAt, level, exp })
      points.set(key, own)
    }
  }
  const friendships = new Map<string, Friendship>()
  for (const [key, { friendship: level, friendshipExp: exp }] of info) {
    if (level === undefined) continue
    const progress = exp === undefined ? undefined : friendshipProgress(level, exp)
    if (!progress || exp === undefined) {
      friendships.set(key, { level })
      continue
    }
    const estimate: Estimate =
      history === undefined
        ? undefined
        : "error" in history
          ? { error: history.error }
          : { days: daysToMaxFriendship({ at, level, exp }, points.get(key) ?? []) }
    friendships.set(key, { level, progress, estimate })
  }
  return friendships
}

/**
 * What the friendship's tip says: the level and how far into it, then below 10 the EXP left and
 * the days.
 */
export function friendshipTip({ level, progress, estimate }: Friendship) {
  const t = text.characters
  const head = t.friendshipLevel(level, progress?.percent)
  if (!progress) return head
  const left = `${head}\n${t.friendshipLeft(MAX_FRIENDSHIP, formatNumber(progress.left))}`
  if (estimate === undefined) return left
  const days =
    "error" in estimate
      ? text.withReason(t.friendshipReadFailed, estimate.error)
      : estimate.days === undefined
        ? t.friendshipNoEstimate
        : estimate.days > MOST_DAYS_SHOWN
          ? t.friendshipOverMonth(MAX_FRIENDSHIP)
          : t.friendshipDays(MAX_FRIENDSHIP, estimate.days)
  return `${left}\n${days}`
}
