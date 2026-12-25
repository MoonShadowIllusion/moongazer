// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** The wish history's commands and events. */

import { listen, type UnlistenFn } from "@tauri-apps/api/event"
import type { UgcRecord } from "@/domain/ugcWishes"
import type { WaitingWishes, WishRecord } from "@/domain/wishes"
import { call, isNullableNumber, isNumber, isRecord, protocolError } from "@/lib/backend/shared"

type StoredWish = Omit<WishRecord, "rank">
/** The records as stored, oldest first; the store gives each its rank. */
export type StoredWishes = {
  /** The official records, and the wishes seen as they were made that have none yet. */
  records: StoredWish[]
  /** Miliastra Wonderland's; the store gives the unranked their rank. */
  ugc: UgcRecord[]
  readAt: number | null
}
export type FileAccount = { uid: number; records: number }
export type WishImport = {
  uid: number
  added: number
  known: number
  /** Miliastra Wonderland's records new to the account, and those it had. */
  ugcAdded: number
  ugcKnown: number
  unknownItems: number
  otherBanners: number
  unreadable: number
  gap: boolean
}
/**
 * What holds up a read: the minute between two reads, until it starts at `until`; a request without an answer for a while, or a failed
 * one to be sent again at `until` (retry number `retry` of `of`).
 */
export type WishWait =
  | { kind: "start"; until: number }
  | { kind: "slow" }
  | { kind: "retry"; retry: number; of: number; until: number }
export type WishProgress = {
  uid: number
  banners: { banner: number; added: number; page: number; done: boolean }[]
  /** Of the first banner not done; null while it goes as usual. */
  wait: WishWait | null
  /** The app reads on its own, for wishes without a record yet. */
  unasked?: boolean
}
export type WishReadEnd = {
  uid: number
  added: [number, number][]
  error: "expired" | "busy" | "failed" | "otherAccount" | "stopped" | null
  /** As in `WishProgress`. */
  unasked?: boolean
}

const BY_GAME = { radiance: "game" } as const
const MARKED = { radiance: "marked" } as const
const UNMARKED = { radiance: "unmarked" } as const

export function parseStoredWishes(text: unknown): StoredWishes {
  if (typeof text !== "string") throw protocolError("wish records")
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw protocolError("wish records")
  }
  if (!isRecord(value) || !Array.isArray(value.records) || !isNullableNumber(value.readAt)) {
    throw protocolError("wish records")
  }
  const radiance = new Set(Array.isArray(value.radiance) ? value.radiance : [])
  const marked = new Set(Array.isArray(value.marked) ? value.marked : [])
  const unmarked = new Set(Array.isArray(value.unmarked) ? value.unmarked : [])
  const records = value.records.map((row): StoredWish => {
    if (!Array.isArray(row)) throw protocolError("wish record")
    const [id, gachaType, itemId, time, name] = row
    if (
      typeof id !== "string" ||
      !isNumber(gachaType) ||
      !isNumber(itemId) ||
      !isNumber(time) ||
      typeof name !== "string"
    ) {
      throw protocolError("wish record")
    }
    const mark = radiance.has(id)
      ? BY_GAME
      : marked.has(id)
        ? MARKED
        : unmarked.has(id)
          ? UNMARKED
          : undefined
    return { id, gachaType, itemId, time, name, ...mark }
  })
  const live = (Array.isArray(value.live) ? value.live : []).map((row): StoredWish => {
    if (!Array.isArray(row)) throw protocolError("live wish")
    const [gachaType, itemId, time, place, radiant] = row
    if (
      !isNumber(gachaType) ||
      !isNumber(itemId) ||
      !isNumber(time) ||
      !isNumber(place) ||
      typeof radiant !== "boolean"
    ) {
      throw protocolError("live wish")
    }
    const id = `live:${gachaType}:${time}:${place}`
    return { id, gachaType, itemId, time, name: "", live: true, ...(radiant && BY_GAME) }
  })
  const ugc = (Array.isArray(value.ugc) ? value.ugc : []).map(row => {
    if (!Array.isArray(row)) throw protocolError("wish record")
    const [id, op, itemId, time, rank, name] = row
    if (
      typeof id !== "string" ||
      !isNumber(op) ||
      !isNumber(itemId) ||
      !isNumber(time) ||
      !isNumber(rank) ||
      typeof name !== "string"
    ) {
      throw protocolError("wish record")
    }
    return { id, op, itemId, time, rank, name }
  })
  // Both are sorted already; the sort is stable, so a ten-wish keeps its order.
  const all = live.length > 0 ? [...records, ...live].sort((a, b) => a.time - b.time) : records
  return { records: all, ugc, readAt: value.readAt }
}

function parseFileAccounts(value: unknown): FileAccount[] {
  if (!Array.isArray(value)) throw protocolError("wish file")
  return value.map(item => {
    if (isRecord(item) && isNumber(item.uid) && isNumber(item.records)) {
      return { uid: item.uid, records: item.records }
    }
    throw protocolError("wish file")
  })
}

function parseImports(value: unknown): WishImport[] {
  if (!Array.isArray(value)) throw protocolError("wish import")
  return value.map(item => {
    if (
      isRecord(item) &&
      isNumber(item.uid) &&
      isNumber(item.added) &&
      isNumber(item.known) &&
      isNumber(item.ugcAdded) &&
      isNumber(item.ugcKnown) &&
      isNumber(item.unknownItems) &&
      isNumber(item.otherBanners) &&
      isNumber(item.unreadable) &&
      typeof item.gap === "boolean"
    ) {
      return {
        uid: item.uid,
        added: item.added,
        known: item.known,
        ugcAdded: item.ugcAdded,
        ugcKnown: item.ugcKnown,
        unknownItems: item.unknownItems,
        otherBanners: item.otherBanners,
        unreadable: item.unreadable,
        gap: item.gap,
      }
    }
    throw protocolError("wish import")
  })
}

export function parseProgress(value: unknown): WishProgress | null {
  if (!isRecord(value) || !isNumber(value.uid) || !Array.isArray(value.banners)) return null
  const banners = value.banners.flatMap(item =>
    isRecord(item) &&
    isNumber(item.banner) &&
    isNumber(item.added) &&
    isNumber(item.page) &&
    typeof item.done === "boolean"
      ? [{ banner: item.banner, added: item.added, page: item.page, done: item.done }]
      : [],
  )
  const wait = parseWait(value.wait)
  return { uid: value.uid, banners, wait, unasked: value.unasked === true }
}

function parseWait(value: unknown): WishWait | null {
  if (!isRecord(value)) return null
  if (value.kind === "slow") return { kind: "slow" }
  if (value.kind === "start" && isNumber(value.until)) {
    return { kind: "start", until: value.until }
  }
  if (
    value.kind === "retry" &&
    isNumber(value.retry) &&
    isNumber(value.of) &&
    isNumber(value.until)
  ) {
    return { kind: "retry", retry: value.retry, of: value.of, until: value.until }
  }
  return null
}

const READ_ERRORS = ["expired", "busy", "failed", "otherAccount", "stopped"] as const

export function parseReadEnd(value: unknown): WishReadEnd | null {
  if (!isRecord(value) || !isNumber(value.uid) || !Array.isArray(value.added)) return null
  const added = value.added.flatMap((pair): [number, number][] =>
    Array.isArray(pair) && isNumber(pair[0]) && isNumber(pair[1]) ? [[pair[0], pair[1]]] : [],
  )
  const error = READ_ERRORS.find(kind => kind === value.error) ?? null
  return { uid: value.uid, added, error, unasked: value.unasked === true }
}

export async function getWishes(uid: number) {
  return parseStoredWishes(await call("wish_records", { uid }))
}

/** Each account's wishes made from `since` on that have no official record yet, by UID. */
export async function getWaitingWishes(since: number): Promise<Record<number, WaitingWishes>> {
  const value = await call("waiting_wishes", { since })
  if (!Array.isArray(value)) throw protocolError("waiting wishes")
  return Object.fromEntries(
    value.map(row => {
      if (!Array.isArray(row) || !row.every(isNumber)) throw protocolError("waiting wishes")
      const [uid, count, oldest] = row
      return [uid, { count, oldest }]
    }),
  )
}

export async function getWishUids(): Promise<number[]> {
  const value = await call("wish_uids")
  if (Array.isArray(value) && value.every(uid => Number.isSafeInteger(uid) && uid > 0)) {
    return value
  }
  throw protocolError("wish account list")
}

export type ArchiveDeleteResult = "deleted" | "changed" | "reading"

/** A compare-and-delete of the exact local records the user reviewed, never cloud data. */
export async function deleteWishArchive(
  uid: number,
  ordinary: string[],
  ugc: string[],
): Promise<ArchiveDeleteResult> {
  const result = await call("delete_wish_archive", { uid, ordinary, ugc })
  if (result === "deleted" || result === "changed" || result === "reading") return result
  throw protocolError("deleted wish archive")
}

/**
 * Sets the user's word on the account's record `id`: won by Capturing Radiance
 * or not; null takes it back. Whether the record took it (not one the game marked).
 */
export async function markRadiance(uid: number, id: string, radiant: boolean | null) {
  const changed = await call("mark_radiance", { uid, id, radiant })
  if (typeof changed !== "boolean") throw protocolError("radiance mark")
  return changed
}

/** Moves the account's records `ids` from the character event's first banner (301) to its second (400). */
export async function refileWishes(uid: number, ids: string[]) {
  const moved = await call("refile_wishes", { uid, ids })
  if (!isNumber(moved)) throw protocolError("refiled wishes")
  return moved
}

/**
 * Asks for a UIGF file: its text and accounts, null when the user cancels.
 * Fails with `read`, `notJson`, `notUigf` or `oldVersion`.
 */
export async function readWishFile(): Promise<{ text: string; accounts: FileAccount[] } | null> {
  const value = await call("read_wish_file")
  if (value === null) return null
  if (isRecord(value) && typeof value.text === "string") {
    return { text: value.text, accounts: parseFileAccounts(value.accounts) }
  }
  throw protocolError("wish file")
}

export async function importWishFile(text: string, uids: number[]) {
  return parseImports(await call("import_wish_file", { text, uids }))
}

/**
 * Writes the account's UIGF file where the user picks: where, and how many
 * records it holds; null when they cancel. `items`: each item's name and type
 * in `lang`, and rank, by item id.
 */
export async function exportWishFile(
  uid: number,
  items: Record<number, [string, string, number]>,
  ugcRanks: Record<number, number>,
  lang: string,
  fileName: string,
): Promise<{ path: string; count: number } | null> {
  const value = await call("export_wish_file", { uid, items, ugcRanks, lang, fileName })
  if (value === null) return null
  if (isRecord(value) && typeof value.path === "string" && isNumber(value.count)) {
    return { path: value.path, count: value.count }
  }
  throw protocolError("wish export")
}

/** Writes a PNG, in base64, where the user picks: its path, null when they cancel. */
export async function saveShareImage(png: string, fileName: string): Promise<string | null> {
  const value = await call("save_share_image", { png, fileName })
  if (value === null || typeof value === "string") return value
  throw protocolError("share image")
}

export async function revealFile(path: string) {
  await call("reveal_file", { path })
}

/** What asking for the wish history to be read again came to. */
export type WishRefresh = "reading" | "noKey" | "off"

/** Reads the account's wish history with its key; every page with `all`. */
export async function refreshWishes(uid: number, all: boolean): Promise<WishRefresh> {
  const value = await call("refresh_wishes", { uid, all })
  if (value === "reading" || value === "noKey" || value === "off") return value
  throw protocolError("wish refresh")
}

/** Stops the read under way; `onWishRead` hears its end. */
export async function cancelWishRead() {
  await call("cancel_wish_read")
}

/** Reads the wish history with the key of a link from elsewhere; false when it has none. */
export async function readWishLink(url: string): Promise<boolean> {
  const value = await call("read_wish_link", { url })
  if (typeof value === "boolean") return value
  throw protocolError("wish link")
}

/** The account's wish history link, to copy; null without one. */
export async function wishLink(uid: number): Promise<string | null> {
  const value = await call("wish_link", { uid })
  if (value === null || typeof value === "string") return value
  throw protocolError("wish link")
}

export async function openUigf() {
  await call("open_uigf")
}

export function onWishProgress(handler: (progress: WishProgress) => void): Promise<UnlistenFn> {
  return listen<unknown>("wishes-progress", event => {
    const progress = parseProgress(event.payload)
    if (progress) handler(progress)
  })
}

export function onWishRead(handler: (end: WishReadEnd) => void): Promise<UnlistenFn> {
  return listen<unknown>("wishes-read", event => {
    const end = parseReadEnd(event.payload)
    if (end) handler(end)
  })
}

/** Wishes of the account `uid` were seen made just now, and stored. */
export function onWishLive(handler: (uid: number) => void): Promise<UnlistenFn> {
  return listen<unknown>("wishes-live", event => {
    if (isNumber(event.payload)) handler(event.payload)
  })
}
