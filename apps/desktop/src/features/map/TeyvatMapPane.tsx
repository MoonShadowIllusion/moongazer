// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button, toast } from "@heroui/react"
import { useState } from "react"
import { PageHeader } from "@/components/PageHeader"
import { Panel } from "@/components/Panel"
import { ROW_BUTTON } from "@/components/SettingRow"
import { Switch } from "@/components/Switch"
import { lang, text } from "@/i18n"
import { openTeyvatMap, setTeyvatMapAlwaysOnTop, toBackendError } from "@/lib/backend"
import { readStored, writeStored } from "@/lib/storage"

const PIN_KEY = "moongazer:map:alwaysOnTop"
const SITE = lang === "zh" ? "miyoushe" : "hoyolab"

function reportError(error: unknown) {
  toast(text.nav.mapFailed, {
    description: toBackendError(error).message,
    variant: "danger",
    timeout: 0,
  })
}

/** Opens the map in its own window, or brings the open window to the front. */
function showMap(pinned: boolean) {
  openTeyvatMap(SITE, pinned).catch(reportError)
}

/**
 * The observatory page: the official Teyvat Interactive Map opens in its own
 * window from here and stays open when this page is left.
 */
export function TeyvatMapPane() {
  const [pinned, setPinned] = useState(() => readStored(PIN_KEY) === "on")

  function toggle(next: boolean) {
    setPinned(next)
    writeStored(PIN_KEY, next ? "on" : "off")
    setTeyvatMapAlwaysOnTop(next).catch(reportError)
  }

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-4 p-6">
      <PageHeader
        title={text.nav.observatory}
        sub={text.observatory.hint}
        slot={
          <Button variant="outline" className={ROW_BUTTON} onPress={() => showMap(pinned)}>
            {text.observatory.open}
          </Button>
        }
      />
      <Panel>
        <div className="flex items-center justify-between gap-6">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="font-normal text-sm">{text.observatory.alwaysOnTop}</span>
            <span className="text-[12px] text-muted">{text.observatory.alwaysOnTopHint}</span>
          </div>
          <Switch checked={pinned} label={text.observatory.alwaysOnTop} onChange={toggle} />
        </div>
      </Panel>
    </div>
  )
}
