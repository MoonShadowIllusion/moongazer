// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { askParty } from "@/domain/gearAsk"
import type { PartyGear } from "@/domain/gearParty"
import { unpackTeam } from "@/domain/gearTeam"
import { createGearWork } from "./gearWork"

/** The suggested pieces of the members of the party shown. */
export const useGearPartyStore = createGearWork(
  askParty,
  (packed, artifacts): PartyGear | null =>
    packed && { ...packed, team: unpackTeam(packed.team, artifacts) },
)
