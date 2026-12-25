// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { toast } from "@heroui/react"
import { useEffect } from "react"
import { text } from "@/i18n"

const t = text.gear.team
/** Work done sooner than this is not told of. */
const QUIET_MS = 300

/** Tells that pieces are being picked, once it takes a while, and why it failed. */
export function useWorking(working: boolean, error: string | null) {
  useEffect(() => {
    if (!working) return
    let shown: string | undefined
    const timer = setTimeout(() => {
      shown = toast(t.working, { isLoading: true, timeout: 0 })
    }, QUIET_MS)
    return () => {
      clearTimeout(timer)
      if (shown !== undefined) toast.close(shown)
    }
  }, [working])
  useEffect(() => {
    if (error !== null) toast(t.failed, { description: error, variant: "danger", timeout: 0 })
  }, [error])
}
