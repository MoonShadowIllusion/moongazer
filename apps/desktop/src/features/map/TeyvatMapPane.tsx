// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button, toast } from "@heroui/react"
import { CircleCheck } from "lucide-react"
import { useEffect, useState } from "react"
import { LabeledSelect } from "@/components/LabeledSelect"
import { notice } from "@/components/noticeToast"
import { PageHeader } from "@/components/PageHeader"
import { Panel } from "@/components/Panel"
import { ROW_BUTTON } from "@/components/SettingRow"
import { Switch } from "@/components/Switch"
import { lang, text } from "@/i18n"
import {
  exportTeyvatMapScript,
  getTeyvatMapBridge,
  installTeyvatMapScript,
  openTeyvatMap,
  openTeyvatMapPage,
  setTeyvatMapAlwaysOnTop,
  setTeyvatMapBridge,
  type TeyvatMapBridge,
  toBackendError,
} from "@/lib/backend"
import { readStored, writeStored } from "@/lib/storage"

const PIN_KEY = "moongazer:map:alwaysOnTop"
const SITE = lang === "zh" ? "miyoushe" : "hoyolab"
const FIELD = "mg-field h-9 w-40 rounded-[8px] border bg-(--field-background) px-2 text-[13px]"
const PORT_FIELD = "mg-field h-9 w-24 rounded-[8px] border bg-(--field-background) px-2 text-[13px]"
const LINK = "inline cursor-pointer text-(--accent-text) hover:underline"

const HOST_OPTIONS = [
  { value: "local", label: text.observatory.hostLocal },
  { value: "all", label: text.observatory.hostAll },
  { value: "custom", label: text.observatory.hostCustom },
]

function isCustomHost(host: string) {
  return host !== "127.0.0.1" && host !== "0.0.0.0"
}

function reportError(error: unknown, title = text.nav.mapFailed) {
  toast(title, {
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
  const [bridge, setBridge] = useState<TeyvatMapBridge>({ host: "127.0.0.1", port: 17890 })
  const [custom, setCustom] = useState(false)
  const [hostDraft, setHostDraft] = useState("127.0.0.1")
  const [portDraft, setPortDraft] = useState("17890")

  useEffect(() => {
    let active = true
    getTeyvatMapBridge()
      .then(saved => {
        if (!active) return
        setBridge(saved)
        setCustom(isCustomHost(saved.host))
        setHostDraft(saved.host)
        setPortDraft(String(saved.port))
      })
      .catch(error => {
        if (active) reportError(error, text.observatory.bridgeFailed)
      })
    return () => {
      active = false
    }
  }, [])

  function toggle(next: boolean) {
    setPinned(next)
    writeStored(PIN_KEY, next ? "on" : "off")
    setTeyvatMapAlwaysOnTop(next).catch(reportError)
  }

  async function apply(nextHost: string, nextPort: number) {
    try {
      const saved = await setTeyvatMapBridge(nextHost, nextPort)
      setBridge(saved)
      setCustom(isCustomHost(saved.host))
      setHostDraft(saved.host)
      setPortDraft(String(saved.port))
    } catch (error) {
      setCustom(isCustomHost(bridge.host))
      setHostDraft(bridge.host)
      setPortDraft(String(bridge.port))
      reportError(error, text.observatory.bridgeFailed)
    }
  }

  function pickHost(kind: string) {
    if (kind === "custom") {
      setCustom(true)
      setHostDraft(bridge.host)
      return
    }
    const next = kind === "all" ? "0.0.0.0" : "127.0.0.1"
    setCustom(false)
    setHostDraft(next)
    if (next !== bridge.host) void apply(next, bridge.port)
  }

  function commitHost() {
    const next = hostDraft.trim()
    if (next === bridge.host) {
      setCustom(isCustomHost(bridge.host))
      setHostDraft(bridge.host)
      return
    }
    void apply(next, bridge.port)
  }

  function commitPort() {
    const next = Number(portDraft)
    if (!Number.isInteger(next) || next < 1 || next > 65535) {
      setPortDraft(String(bridge.port))
      toast(text.observatory.bridgeFailed, {
        description: text.observatory.invalidPort,
        variant: "danger",
        timeout: 0,
      })
      return
    }
    if (next === bridge.port) {
      setPortDraft(String(next))
      return
    }
    void apply(bridge.host, next)
  }

  async function exportScript() {
    try {
      const path = await exportTeyvatMapScript()
      if (path === null) return
      const name = path.split(/[\\/]/).at(-1) ?? path
      notice(CircleCheck, "success", text.observatory.exported, name, [])
    } catch (error) {
      reportError(error, text.observatory.exportFailed)
    }
  }

  async function installScript() {
    try {
      await installTeyvatMapScript()
    } catch (error) {
      reportError(error, text.observatory.installFailed)
    }
  }

  async function openPage() {
    try {
      await openTeyvatMapPage()
    } catch (error) {
      reportError(error, text.observatory.openPageFailed)
    }
  }

  const preset = custom ? "custom" : bridge.host === "0.0.0.0" ? "all" : "local"

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-4 p-6">
      <PageHeader
        title={text.nav.observatory}
        sub={text.observatory.hint}
        slot={
          <>
            <Button variant="outline" className={ROW_BUTTON} onPress={() => showMap(pinned)}>
              {text.observatory.open}
            </Button>
            <Button variant="outline" className={ROW_BUTTON} onPress={() => void exportScript()}>
              {text.observatory.export}
            </Button>
            <Button variant="outline" className={ROW_BUTTON} onPress={() => void installScript()}>
              {text.observatory.install}
            </Button>
          </>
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
        <div className="flex flex-col gap-2 border-(--separator) border-t pt-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="font-normal text-sm">{text.observatory.bridge}</span>
            <span className="text-[12px] text-muted">{text.observatory.bridgeHint}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <LabeledSelect
              label={text.observatory.bridgeHost}
              value={preset}
              options={HOST_OPTIONS}
              onChange={pickHost}
              className="w-[190px]"
            />
            {custom && (
              <input
                aria-label={text.observatory.bridgeHost}
                value={hostDraft}
                onChange={event => setHostDraft(event.target.value)}
                onBlur={commitHost}
                onKeyDown={event => {
                  if (event.key === "Enter") event.currentTarget.blur()
                }}
                className={FIELD}
              />
            )}
            <label className="flex items-center gap-2 text-[12px] text-muted">
              {text.observatory.bridgePort}
              <input
                aria-label={text.observatory.bridgePort}
                type="number"
                min={1}
                max={65535}
                value={portDraft}
                onChange={event => setPortDraft(event.target.value)}
                onBlur={commitPort}
                onKeyDown={event => {
                  if (event.key === "Enter") event.currentTarget.blur()
                }}
                className={PORT_FIELD}
              />
            </label>
          </div>
        </div>
      </Panel>
      <Panel>
        <div className="flex flex-col gap-3">
          <span className="font-normal text-sm">{text.observatory.tipsTitle}</span>
          <div className="flex flex-col gap-0.5 text-[12px] text-muted">
            <span className="text-[13px]">{text.observatory.tipsInAppTitle}</span>
            <p>{text.observatory.tipsInApp}</p>
          </div>
          <div className="flex flex-col gap-0.5 text-[12px] text-muted">
            <span className="text-[13px]">{text.observatory.tipsInBrowserTitle}</span>
            <p>
              {text.observatory.tipsInBrowserBefore}
              <button type="button" className={LINK} onClick={() => void installScript()}>
                {text.observatory.install}
              </button>
              {text.observatory.tipsInBrowserMiddle}
              <button type="button" className={LINK} onClick={() => void openPage()}>
                {text.observatory.openPage}
              </button>
              {text.observatory.tipsInBrowserAfter}
            </p>
          </div>
          <div className="flex flex-col gap-0.5 text-[12px] text-muted">
            <span className="text-[13px]">{text.observatory.tipsOtherTitle}</span>
            <p>{text.observatory.tipsOther}</p>
            <p>{text.observatory.tipsAndroid}</p>
          </div>
        </div>
      </Panel>
    </div>
  )
}
