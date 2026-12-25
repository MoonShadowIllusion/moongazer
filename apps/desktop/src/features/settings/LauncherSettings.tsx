// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { FolderOpen } from "lucide-react"
import { Fragment, useEffect, useState } from "react"
import { ConfirmDelete } from "@/components/ConfirmDelete"
import { ROW_BUTTON, Row } from "@/components/SettingRow"
import { Switch } from "@/components/Switch"
import { text } from "@/i18n"
import { CLIENTS, GAME_FILES } from "@/lib/backend/launcher"
import { useLauncherStore } from "@/stores/launcherStore"
import { Section } from "./parts"

const t = text.launcher

export function LauncherSettings() {
  const status = useLauncherStore(s => s.status)
  const loadError = useLauncherStore(s => s.loadError)
  const busy = useLauncherStore(s => s.editing || s.launching !== null)
  const { configure, refresh, resetCorrupt, toggleStarward } = useLauncherStore.getState()
  const [confirmReset, setConfirmReset] = useState(false)
  useEffect(() => {
    void refresh()
  }, [refresh])
  return (
    <Section title={t.title} link="launcher">
      {loadError ? (
        <div className="flex items-center gap-3 py-3 text-[13px] text-(--err)">
          <span className="mr-auto">{loadError === "corrupt" ? t.corrupt : t.storage}</span>
          {loadError === "corrupt" && (
            <>
              <Button variant="tertiary" isDisabled={busy} onPress={() => setConfirmReset(true)}>
                {t.reset}
              </Button>
              <ConfirmDelete
                open={confirmReset}
                title={t.resetTitle}
                busy={busy}
                onAnswer={confirmed => {
                  setConfirmReset(false)
                  if (confirmed) void resetCorrupt()
                }}
              >
                {t.resetHint}
              </ConfirmDelete>
            </>
          )}
          <Button variant="outline" isDisabled={busy} onPress={() => void refresh()}>
            {t.retry}
          </Button>
        </div>
      ) : (
        status &&
        CLIENTS.map(client => {
          const { path, silent } = status.prefs[client]
          const file = GAME_FILES[client]
          const pick = path ? t.change : t.pick
          return (
            <Fragment key={client}>
              <Row title={t[client]} path={path} hint={path ? undefined : t.unset(file)}>
                <div className="flex flex-none gap-2">
                  {path && (
                    <Button
                      variant="ghost"
                      className={ROW_BUTTON}
                      aria-label={`${t.clear} · ${t[client]}`}
                      isDisabled={busy}
                      onPress={() => void configure(client, { kind: "clear" })}
                    >
                      {t.clear}
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    className={ROW_BUTTON}
                    aria-label={`${pick} · ${t[client]}`}
                    isDisabled={busy}
                    onPress={() => void configure(client, { kind: "pick" })}
                  >
                    <FolderOpen aria-hidden className="m-0 size-[15px]" />
                    {pick}
                  </Button>
                </div>
              </Row>
              <Row title={t.askOn}>
                <Switch
                  checked={!silent}
                  label={`${t.askOn} · ${t[client]}`}
                  disabled={busy}
                  onChange={on => void configure(client, { kind: "setSilent", silent: !on })}
                />
              </Row>
            </Fragment>
          )
        })
      )}
      {status && !loadError && (
        <Row
          title={t.starward}
          hint={status.starwardAvailable ? t.starwardHint : t.starwardUnavailable}
        >
          <Switch
            checked={status.starwardEnabled}
            label={t.starward}
            disabled={busy || !status.starwardAvailable}
            onChange={enabled => void toggleStarward(enabled)}
          />
        </Row>
      )}
    </Section>
  )
}
