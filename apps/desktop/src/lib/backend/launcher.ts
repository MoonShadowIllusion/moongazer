// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { listen } from "@tauri-apps/api/event"
import { call, isNullableNumber, isNullableString, isRecord, protocolError } from "./shared"

export const CLIENTS = ["cn", "global"] as const
export const GAME_FILES = { cn: "YuanShen.exe", global: "GenshinImpact.exe" }
export type Client = (typeof CLIENTS)[number]
type Preference = { path: string | null; silent: boolean }
type Detection = { candidate: string | null }
export type LauncherStatus = {
  prefs: Record<Client, Preference>
  starwardAvailable: boolean
  starwardEnabled: boolean
  cn: Detection
  global: Detection
  running: boolean | null
  startedAt: number | null
}
export type Action =
  | { kind: "pick" | "clear" }
  | { kind: "setSilent"; silent: boolean }
  | { kind: "answer"; candidate: string; save: boolean; silent: boolean }

function preference(value: unknown): value is Preference {
  return isRecord(value) && isNullableString(value.path) && typeof value.silent === "boolean"
}

function detection(value: unknown): value is Detection {
  return isRecord(value) && isNullableString(value.candidate)
}

export function parseLauncherStatus(value: unknown): LauncherStatus {
  if (
    !isRecord(value) ||
    !isRecord(value.prefs) ||
    !preference(value.prefs.cn) ||
    !preference(value.prefs.global) ||
    typeof value.starwardAvailable !== "boolean" ||
    !(value.prefs.starward === null || typeof value.prefs.starward === "boolean") ||
    !detection(value.cn) ||
    !detection(value.global) ||
    !isNullableNumber(value.startedAt) ||
    !(value.running === null || typeof value.running === "boolean")
  ) {
    throw protocolError("launcher status")
  }
  return {
    prefs: { cn: value.prefs.cn, global: value.prefs.global },
    starwardAvailable: value.starwardAvailable,
    starwardEnabled: value.starwardAvailable && value.prefs.starward !== false,
    cn: value.cn,
    global: value.global,
    running: value.running,
    startedAt: value.startedAt,
  }
}

export async function launcherStatus() {
  return parseLauncherStatus(await call("launcher_status"))
}

export async function resetCorruptLauncher() {
  await call("reset_corrupt_launcher")
}

export function onLauncherChange(refresh: () => void) {
  return listen("launcher-changed", refresh)
}

export async function configureGame(client: Client, action: Action) {
  const changed = await call("configure_game", { client, action })
  if (typeof changed !== "boolean") throw protocolError("game configuration")
  return changed
}

export async function setStarward(enabled: boolean) {
  await call("set_starward", { enabled })
}

export async function launchGame(client: Client) {
  const outcome = await call("launch_game", { client })
  if (outcome !== "started" && outcome !== "starwardFailed") throw protocolError("game launch")
  return outcome
}
