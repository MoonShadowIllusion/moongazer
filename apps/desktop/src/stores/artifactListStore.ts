// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { create } from "zustand"
import type { EquipFilter, SlotKey } from "@/domain/good"

export type ArtifactSort = "level" | "substats" | "acquired"

/** How the artifact cards are filtered and sorted. */
type ArtifactListState = {
  /** null shows every slot. */
  slot: SlotKey | null
  /** A set key; null shows every set. */
  set: string | null
  equip: EquipFilter
  sort: ArtifactSort
  setSlot: (slot: SlotKey | null) => void
  setSet: (set: string | null) => void
  setEquip: (equip: EquipFilter) => void
  setSort: (sort: ArtifactSort) => void
  /** Puts the filters back; the sort stays. */
  reset: () => void
}

export const useArtifactListStore = create<ArtifactListState>(update => ({
  slot: null,
  set: null,
  equip: "all",
  sort: "level",
  setSlot: slot => update({ slot }),
  setSet: set => update({ set }),
  setEquip: equip => update({ equip }),
  setSort: sort => update({ sort }),
  reset: () => update({ slot: null, set: null, equip: "all" }),
}))
