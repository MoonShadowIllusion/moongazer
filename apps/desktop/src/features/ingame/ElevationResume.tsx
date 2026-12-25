// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useEffect } from "react"
import { takeResumePage } from "@/lib/backend/elevation"
import { useElevationStore } from "@/stores/elevationStore"

/** After an elevated restart, opens the page it was asked from. */
export function ElevationResume() {
  useEffect(() => {
    void useElevationStore.getState().load()
    takeResumePage()
      .then(page => {
        if (page?.startsWith("#/")) location.hash = page
      })
      .catch(() => {
        // Nothing to go back to: the app opens as usual.
      })
  }, [])
  return null
}
