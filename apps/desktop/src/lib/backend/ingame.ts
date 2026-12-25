// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { listen } from "@tauri-apps/api/event"
import type { EquipJob } from "@/domain/ingameEquip"
import { call, isNullableString, isRecord } from "./shared"

/**
 * An artifact with the lock or the star to give it: `star` goes before `lock`. With `lock` null and
 * no `star` it is only selected in the bag, both left as the game has them.
 */
export type LockTarget = { guid: string; lock: boolean | null; star?: boolean }
/**
 * How a job ended: `failure` null when every target is done. `unsure` when a lock or a star may be
 * left changed, of the weapon or artifact `changed` (null when not known); `star` when that had a
 * star.
 */
export type IngameFinished = {
  failure: string | null
  unsure: boolean
  changed: string | null
  star: boolean
}

function readFinished(value: unknown): IngameFinished | null {
  if (!isRecord(value) || !isNullableString(value.failure) || !isNullableString(value.changed))
    return null
  return {
    failure: value.failure,
    unsure: value.unsure === true,
    changed: value.changed,
    star: value.star === true,
  }
}

/**
 * Starts setting each target's lock or star in the game; the job reports through the listeners below.
 * `order` is the 5-star pieces as the bag lists them, `total` all the account's artifacts.
 */
export async function ingameLock(
  uid: number,
  order: string[],
  total: number,
  targets: LockTarget[],
) {
  await call("ingame_lock", { uid, order, total, targets })
}

export async function ingameCancel() {
  await call("ingame_cancel")
}

/** Each target done, by guid. */
export function onIngameDone(handler: (guid: string) => void) {
  return listen<unknown>("ingame://done", event => {
    if (typeof event.payload === "string") handler(event.payload)
  })
}

export function onIngameFinished(handler: (finished: IngameFinished) => void) {
  return listen<unknown>("ingame://finished", event => {
    const finished = readFinished(event.payload)
    if (finished) handler(finished)
  })
}

/**
 * Starts putting each job's pieces on its character in the game, in turn; it reports through the
 * listeners below. The jobs are of one account.
 */
export async function ingameEquip(uid: number, jobs: readonly EquipJob[]) {
  const outfits = jobs.map(({ weapon, element, weaponType, card, cards, pieces }) => ({
    weapon,
    element,
    weaponType,
    card,
    cards,
    pieces,
  }))
  await call("ingame_equip", { uid, outfits })
}

/** Each piece put on, by guid. */
export function onEquipDone(handler: (guid: string) => void) {
  return listen<unknown>("ingame://equip-done", event => {
    if (typeof event.payload === "string") handler(event.payload)
  })
}

export function onEquipFinished(handler: (finished: IngameFinished) => void) {
  return listen<unknown>("ingame://equip-finished", event => {
    const finished = readFinished(event.payload)
    if (finished) handler(finished)
  })
}
