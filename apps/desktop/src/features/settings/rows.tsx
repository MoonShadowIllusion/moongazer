// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useEffect } from "react"
import { ROW_BUTTON, Row, Segments } from "@/components/SettingRow"
import { Switch } from "@/components/Switch"
import type { WishRecord } from "@/domain/wishes"
import { ExportMenu, ImportButton } from "@/features/wishes/ImportExport"
import { RecordsNotice } from "@/features/wishes/RecordsView"
import { useWishAccount } from "@/features/wishes/wishAccount"
import { LANG_NAMES, type Lang, lang, text } from "@/i18n"
import { formatNumber, shownUid } from "@/lib/format"
import { useAppearanceStore } from "@/stores/appearanceStore"
import { useCaptureStore } from "@/stores/captureStore"
import { useIconStore } from "@/stores/iconStore"
import { useMessageStore } from "@/stores/messageStore"
import { useStartupStore } from "@/stores/startupStore"
import { useWishStore } from "@/stores/wishStore"

/** The settings both the settings page and the welcome guide show, each saved as it changes. */

const LANGS: { value: Lang; label: string }[] = [
  { value: "zh", label: LANG_NAMES.zh },
  { value: "en", label: LANG_NAMES.en },
]

const CLOSE_ACTIONS = [
  { value: "tray", label: text.settings.closeActions.tray },
  { value: "quit", label: text.settings.closeActions.quit },
] as const

export function LanguageRow() {
  return (
    <Segments
      label={text.settings.language}
      value={lang}
      options={LANGS}
      onPick={picked => useAppearanceStore.getState().setLanguage(picked)}
    />
  )
}

/** Read each time they show: Task Manager can turn it off too. The second only while it is on. */
export function StartupRows() {
  const startup = useStartupStore(s => s.startup)
  const error = useStartupStore(s => s.error)
  const { load, save } = useStartupStore.getState()
  useEffect(() => {
    void load()
  }, [load])
  const t = text.settings
  const on = startup === "tray" || startup === "window"
  return (
    <>
      <Row
        title={t.startup}
        hint={t.startupHint}
        error={
          error && text.withReason(error.saving ? t.saveFailed : t.startupLoadFailed, error.message)
        }
      >
        <Switch
          checked={on}
          label={t.startup}
          disabled={startup === null}
          onChange={next => void save(next ? "tray" : "off")}
        />
      </Row>
      {on && (
        <Row title={t.startupTray} hint={t.startupTrayHint}>
          <Switch
            checked={startup === "tray"}
            label={t.startupTray}
            onChange={next => void save(next ? "tray" : "window")}
          />
        </Row>
      )}
    </>
  )
}

export function CloseWindowRow() {
  const closeQuits = useAppearanceStore(s => s.closeQuits)
  return (
    <Segments
      label={text.settings.closeWindow}
      value={closeQuits ? "quit" : "tray"}
      options={CLOSE_ACTIONS}
      onPick={picked => useAppearanceStore.getState().setCloseQuits(picked === "quit")}
    />
  )
}

export function NotifyRow() {
  const notify = useMessageStore(s => s.notify)
  return (
    <Row title={text.settings.notify} hint={text.settings.notifyHint}>
      <Switch
        checked={notify}
        label={text.settings.notify}
        onChange={on => useMessageStore.getState().setNotify(on)}
      />
    </Row>
  )
}

export function AutoStartRow() {
  const autoStart = useCaptureStore(s => s.autoStart)
  const error = useCaptureStore(s => s.autoStartError)
  return (
    <Row
      title={text.settings.autoStart}
      hint={text.settings.autoStartHint}
      error={error && text.withReason(text.settings.saveFailed, error)}
    >
      <Switch
        checked={autoStart === true}
        label={text.settings.autoStart}
        disabled={autoStart === null}
        onChange={on => void useCaptureStore.getState().setAutoStart(on)}
      />
    </Row>
  )
}

export function WishAutoReadRow() {
  const autoRead = useWishStore(s => s.autoRead)
  const error = useWishStore(s => s.autoReadError)
  const t = text.wishes.settings
  return (
    <Row
      title={t.autoRead}
      hint={t.autoReadHint}
      error={error && text.withReason(t.saveFailed, error)}
    >
      <Switch
        checked={autoRead === true}
        label={t.autoRead}
        disabled={autoRead === null}
        onChange={on => void useWishStore.getState().setAutoRead(on)}
      />
    </Row>
  )
}

/** A stable empty list: a selector returning a new one each time re-renders without end. */
const NO_RECORDS: readonly WishRecord[] = []

/** UIGF files in and out, rarely needed: for the account the wishes page shows. */
export function WishFilesRow() {
  const { uid, name } = useWishAccount()
  const masked = useAppearanceStore(s => s.maskUid)
  const records = useWishStore(s => (s.uid === uid ? s.records : NO_RECORDS))
  useEffect(() => {
    if (uid !== null) void useWishStore.getState().load(uid)
  }, [uid])
  const t = text.wishes.settings
  return (
    <>
      <Row
        title={t.files}
        hint={
          uid === null ? t.filesNoAccount : t.filesHintOf(name ?? `UID ${shownUid(uid, masked)}`)
        }
      >
        {uid !== null && (
          <div className="flex flex-none items-center gap-2">
            <ImportButton uid={uid} outline className={ROW_BUTTON} />
            <ExportMenu
              uid={uid}
              name={name ?? String(uid)}
              records={records}
              className={ROW_BUTTON}
              outline
            />
          </div>
        )}
      </Row>
      {uid !== null && <RecordsNotice uid={uid} />}
    </>
  )
}

export function IconPrefetchRow() {
  const prefetch = useIconStore(s => s.prefetch)
  const progress = useIconStore(s => s.progress)
  const error = useIconStore(s => s.error)
  const t = text.settings
  let detail: string | null = null
  if (prefetch && progress) {
    const done = formatNumber(progress.done)
    const total = formatNumber(progress.total)
    if (progress.running) detail = t.iconsProgress(done, total)
    else if (progress.done < progress.total) detail = t.iconsPartial(done, total)
    else detail = t.iconsDone(total)
  }
  return (
    <Row
      title={t.icons}
      hint={t.iconsHint}
      detail={detail}
      error={error && text.withReason(t.iconsFailed, error)}
    >
      <Switch
        checked={prefetch}
        label={t.icons}
        onChange={on => useIconStore.getState().setPrefetch(on)}
      />
    </Row>
  )
}
