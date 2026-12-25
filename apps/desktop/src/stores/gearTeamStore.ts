// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { askTeam } from "@/domain/gearAsk"
import { unpackTeam } from "@/domain/gearTeam"
import { createGearWork } from "./gearWork"

/** Every character's suggested pieces. */
export const useGearTeamStore = createGearWork(askTeam, unpackTeam)
