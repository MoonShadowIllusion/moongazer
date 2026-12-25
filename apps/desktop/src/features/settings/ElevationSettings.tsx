// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { useEffect } from "react"
import { Row } from "@/components/SettingRow"
import { Switch } from "@/components/Switch"
import { text } from "@/i18n"
import type { Elevation } from "@/lib/backend/elevation"
import { type ElevationError, useElevationStore } from "@/stores/elevationStore"
import { Section } from "./parts"

const t = text.ingame.settings

/** What the switch's row says under its hint. */
export function elevationLines(
  status: Elevation | null,
  error: ElevationError | null,
): { detail: string | null; error: string | null } {
  if (!status) return { detail: null, error: null }
  if (!status.available) return { detail: text.settings.grantUnavailable, error: null }
  const now = status.elevated ? t.elevated : t.notElevated
  const grant = status.grant
  const state = grant?.protected ? t.grantStates[grant.state] : null
  const detail = state ? `${now}${state}` : now
  let shown: string | null = null
  if (error?.kind === "declined") {
    shown = error.on === false ? t.declinedOff : error.on ? t.declinedOn : t.restartDeclined
  } else if (error?.kind === "unprotected") shown = t.unprotected
  else if (error?.kind === "folder") shown = t.folder(error.message)
  else if (error?.kind === "unavailable") shown = text.settings.grantUnavailable
  else if (error) {
    const prefix = error.on === false ? t.failedOff : error.on ? t.failedOn : t.restartFailed
    shown = text.withReason(prefix, error.message)
  } else if (status.grant && !status.grant.protected) shown = t.unprotectedLeft
  return { detail, error: shown }
}

function ElevationRow() {
  const status = useElevationStore(s => s.status)
  const error = useElevationStore(s => s.error)
  const busy = useElevationStore(s => s.busy)
  useEffect(() => {
    void useElevationStore.getState().load()
  }, [])
  const lines = elevationLines(status, error)
  return (
    <Row title={t.grant} hint={t.grantHint} detail={lines.detail} error={lines.error}>
      <Switch
        checked={status?.grant != null}
        label={t.grant}
        disabled={busy || !status?.available}
        onChange={on => void useElevationStore.getState().setGrant(on)}
      />
    </Row>
  )
}

export function ElevationSettings() {
  return (
    <Section title={t.title} link="ingame">
      <ElevationRow />
    </Section>
  )
}
