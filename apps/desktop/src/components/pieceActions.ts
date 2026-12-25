// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { LocateFixed, Lock, LockOpen, type LucideIcon, Star, StarOff } from "lucide-react"
import type { Artifact } from "@/domain/good"
import { lockable } from "@/domain/ingame"
import { text } from "@/i18n"
import type { LockTarget } from "@/lib/backend/ingame"
import { WINDOWS } from "@/lib/platform"
import { useAccountStore } from "@/stores/accountStore"
import { askPiece } from "@/stores/ingameStore"

const { picker, star, locate } = text.ingame

/** A row of an artifact's menu. */
export type PieceAction = { id: string; icon: LucideIcon; label: string; onAction: () => void }

/**
 * What can be done in the game to an artifact of the account shown, by its lock and star as last
 * read; nothing where the game could not be told which one it is.
 */
export function ingameActions({ guid }: Pick<Artifact, "guid">): PieceAction[] {
  const { shown, entries } = useAccountStore.getState()
  const entry = shown ? entries[shown.id] : undefined
  const uid = shown?.uid ?? null
  if (!WINDOWS || uid === null || entry?.status !== "ready") return []
  const { artifacts } = entry.account
  const piece = artifacts.find(each => each.guid === guid)
  if (!piece || !lockable(piece)) return []
  const ask = (want: Omit<LockTarget, "guid">) => () =>
    askPiece(uid, artifacts, { guid: piece.guid, ...want })
  return [
    piece.lock
      ? { id: "unlock", icon: LockOpen, label: picker.unlock, onAction: ask({ lock: false }) }
      : { id: "lock", icon: Lock, label: picker.lock, onAction: ask({ lock: true }) },
    piece.astralMark
      ? {
          id: "unstar",
          icon: StarOff,
          label: star.remove,
          onAction: ask({ lock: null, star: false }),
        }
      : { id: "star", icon: Star, label: star.add, onAction: ask({ lock: null, star: true }) },
    { id: "locate", icon: LocateFixed, label: locate.button, onAction: ask({ lock: null }) },
  ]
}
