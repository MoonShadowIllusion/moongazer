// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { FolderInput, FolderOpen, RotateCcw } from "lucide-react"
import { useEffect, useState } from "react"
import { PageHeader } from "@/components/PageHeader"
import { ROW_BUTTON, Row, Segments } from "@/components/SettingRow"
import { Switch } from "@/components/Switch"
import { lang, text } from "@/i18n"
import {
  type DataDir,
  getDataDir,
  moveDataDir,
  openDataDir,
  planDataDir,
  toBackendError,
} from "@/lib/backend"
import type { NumberStyle } from "@/lib/format"
import { WINDOWS } from "@/lib/platform"
import { useRoute } from "@/lib/route"
import { type ThemeMode, useAppearanceStore } from "@/stores/appearanceStore"
import { useCaptureStore } from "@/stores/captureStore"
import { useRestartStore } from "@/stores/restartStore"
import { useWishStore } from "@/stores/wishStore"
import { CaptureMethodRows } from "./CaptureMethod"
import { ElevationSettings } from "./ElevationSettings"
import { GuideSettings } from "./GuideSettings"
import { LauncherSettings } from "./LauncherSettings"
import { Section } from "./parts"
import {
  AutoStartRow,
  CloseWindowRow,
  IconPrefetchRow,
  LanguageRow,
  NotifyRow,
  StartupRows,
  WishAutoReadRow,
  WishFilesRow,
} from "./rows"
import { AutoCheckRow, UpdateProbeRow, UpdateRouteRow } from "./updateRows"

const THEMES: { value: ThemeMode; label: string }[] = [
  { value: "system", label: text.theme.system },
  { value: "light", label: text.theme.light },
  { value: "dark", label: text.theme.dark },
]

const NUMBER_STYLES: { value: NumberStyle; label: string }[] = [
  { value: "wan", label: text.settings.numberStyles.wan },
  { value: "kmb", label: text.settings.numberStyles.kmb },
]

/** #/settings/<link>: scrolls to that card, then drops it from the address so the link works again. */
function useJump() {
  const route = useRoute()
  const target = route.page === "settings" ? route.param : undefined
  useEffect(() => {
    if (target === undefined) return
    // Replaced, not pushed, so going back skips the jump.
    location.replace("#/settings")
    const card = [...document.querySelectorAll<HTMLElement>("[data-link]")].find(
      el => el.dataset.link === target,
    )
    card?.scrollIntoView({ block: "start" })
  }, [target])
}

export function SettingsPage() {
  useJump()
  return (
    <div className="mx-auto flex max-w-[1240px] flex-col gap-4 p-6">
      <PageHeader title={text.settings.title} />
      <GeneralPanel />
      <AppearancePanel />
      <GuideSettings />
      {WINDOWS && <LauncherSettings />}
      <SyncSection />
      {WINDOWS && <ElevationSettings />}
      <WishSection />
      <DataPanel />
      {WINDOWS && <UpdatesPanel />}
    </div>
  )
}

/** The wishes page's settings. */
function WishSection() {
  const hideEmpty = useWishStore(s => s.hideEmpty)
  const hideNovice = useWishStore(s => s.hideNovice)
  const store = useWishStore.getState
  const t = text.wishes
  return (
    <Section title={t.settings.title} link="wishes">
      <WishAutoReadRow />
      <WishFilesRow />
      <Row title={t.display.hideEmpty} hint={t.settings.hideEmptyHint}>
        <Switch checked={hideEmpty} label={t.display.hideEmpty} onChange={store().setHideEmpty} />
      </Row>
      <Row title={t.display.hideNovice} hint={t.settings.hideNoviceHint}>
        <Switch
          checked={hideNovice}
          label={t.display.hideNovice}
          onChange={store().setHideNovice}
        />
      </Row>
    </Section>
  )
}

/** Auto sync's settings. */
function SyncSection() {
  const loaded = useCaptureStore(s => s.status !== null)
  const loadError = useCaptureStore(s => s.loadError)
  const store = useCaptureStore.getState
  return (
    <Section title={text.settings.sync} link="sync">
      <AutoStartRow />
      <Row
        title={text.settings.status}
        hint={text.settings.statusHint}
        error={loadError && text.withReason(text.settings.syncLoadFailed, loadError)}
      >
        <Button
          variant="outline"
          aria-label={text.settings.viewStatus}
          isDisabled={!loaded}
          onPress={() => store().setPanelOpen(true)}
          className={ROW_BUTTON}
        >
          {text.settings.view}
        </Button>
      </Row>
      {WINDOWS && <CaptureMethodRows />}
    </Section>
  )
}

function GeneralPanel() {
  return (
    <Section title={text.settings.general}>
      <LanguageRow />
      {WINDOWS && <StartupRows />}
      <CloseWindowRow />
      <NotifyRow />
    </Section>
  )
}

function UpdatesPanel() {
  return (
    <Section title={text.update.title}>
      <AutoCheckRow />
      <UpdateRouteRow />
      <UpdateProbeRow />
    </Section>
  )
}

function moveFailed(e: unknown) {
  const error = toBackendError(e)
  return text.withReason(
    text.settings.moveFailed,
    text.settings.locationErrors.get(error.kind) ?? error.message,
  )
}

function DataPanel() {
  const [data, setData] = useState<DataDir | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    getDataDir().then(setData, (e: unknown) => setError(toBackendError(e).message))
  }, [])
  // The default folder, or one picked in a dialog; then a restart moves the data there.
  const change = async (useDefault: boolean) => {
    setError(null)
    try {
      const plan = await planDataDir(useDefault)
      if (!plan) return
      const s = text.settings
      await useRestartStore.getState().ask(
        {
          title: useDefault ? s.resetTitle : s.moveTitle,
          body: [plan.existing ? s.switchTo(plan.dir) : s.moveTo(plan.dir), s.moveNote],
          run: () => moveDataDir(plan.dir).catch((e: unknown) => setError(moveFailed(e))),
        },
        true,
      )
    } catch (e) {
      setError(moveFailed(e))
    }
  }
  return (
    <Section title={text.settings.data}>
      <Row title={text.settings.snapshots} hint={text.settings.snapshotsHint} />
      <IconPrefetchRow />
      <Row
        title={text.settings.dataDir}
        path={data?.dir}
        hint={data && !data.movable ? text.settings.dataDirFixedHint : text.settings.dataDirHint}
        error={error}
      >
        <div className="flex flex-none gap-2">
          {data?.movable && !data.isDefault && (
            <Button variant="outline" onPress={() => void change(true)} className={ROW_BUTTON}>
              <RotateCcw aria-hidden className="m-0 size-[15px]" />
              {text.settings.resetDir}
            </Button>
          )}
          {data?.movable && (
            <Button variant="outline" onPress={() => void change(false)} className={ROW_BUTTON}>
              <FolderInput aria-hidden className="m-0 size-[15px]" />
              {text.settings.changeDir}
            </Button>
          )}
          <Button
            variant="outline"
            onPress={() => {
              setError(null)
              openDataDir().catch((e: unknown) =>
                setError(text.withReason(text.settings.openFailed, toBackendError(e).message)),
              )
            }}
            className={ROW_BUTTON}
          >
            <FolderOpen aria-hidden className="m-0 size-[15px]" />
            {text.settings.openDir}
          </Button>
        </div>
      </Row>
    </Section>
  )
}

function AppearancePanel() {
  const theme = useAppearanceStore(s => s.theme)
  const glass = useAppearanceStore(s => s.glass)
  const motion = useAppearanceStore(s => s.motion)
  const maskUid = useAppearanceStore(s => s.maskUid)
  const numbers = useAppearanceStore(s => s.numbers)
  const store = useAppearanceStore.getState
  return (
    <Section title={text.settings.ui}>
      <Segments
        label={text.settings.theme}
        value={theme}
        options={THEMES}
        onPick={(picked, from) => store().setTheme(picked, from)}
      />
      <Row title={text.settings.glass} hint={text.settings.glassHint}>
        <Switch checked={glass} label={text.settings.glass} onChange={on => store().setGlass(on)} />
      </Row>
      <Row title={text.settings.motion} hint={text.settings.motionHint}>
        <Switch
          checked={motion}
          label={text.settings.motion}
          onChange={on => store().setMotion(on)}
        />
      </Row>
      <Segments
        label={text.settings.numbers}
        value={numbers}
        options={NUMBER_STYLES}
        onPick={picked => store().setNumbers(picked)}
        disabledHint={lang === "en" ? text.settings.numbersEnglish : undefined}
      />
      <Row title={text.settings.maskUid} hint={text.settings.maskUidHint}>
        <Switch
          checked={maskUid}
          label={text.settings.maskUid}
          onChange={on => store().setMaskUid(on)}
        />
      </Row>
    </Section>
  )
}
