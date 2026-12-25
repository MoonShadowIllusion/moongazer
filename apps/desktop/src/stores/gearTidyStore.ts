// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { askReach, askUsed } from "@/domain/gearAsk"
import { idsOf, type PieceId } from "@/domain/gearTidy"
import type { Artifact } from "@/domain/good"
import { createGearWork } from "./gearWork"

/** By id, so that an answer stays good for the same pieces in the next snapshot. */
function byId<T>(found: readonly [number, T][], artifacts: readonly Artifact[]) {
  const idOf = idsOf(artifacts)
  return new Map(
    found.flatMap(([place, value]): [PieceId, T][] => {
      const artifact = artifacts[place]
      const id = artifact && idOf(artifact)
      return id === undefined ? [] : [[id, value]]
    }),
  )
}

/** The pieces everyone's tab and the saved parties suggest, with the characters they are for. */
export const useGearUsedStore = createGearWork(askUsed, byId<string[]>)
/** The best chance each piece has to reach the grade kept from. */
export const useGearReachStore = createGearWork(askReach, byId<{ by: string; chance: number }>)
