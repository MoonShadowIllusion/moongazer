// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button } from "@heroui/react"
import { RotateCw } from "lucide-react"
import { CardHeader } from "@/components/CardHeader"
import { Panel } from "@/components/Panel"
import { StatusDot, type Tone } from "@/components/StatusDot"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { canInstall, type UpdateStatus, useUpdateStore } from "@/stores/updateStore"
import { SUBPAGES, SubpageLink } from "./subpages"

const TONE: Record<UpdateStatus, Tone> = {
  idle: "idle",
  checking: "idle",
  upToDate: "ok",
  available: "warn",
  downloading: "idle",
  ready: "warn",
  restarting: "idle",
  disabled: "idle",
  error: "bad",
}

const FAILED = {
  check: text.update.checkFailed,
  download: text.update.downloadFailed,
  install: text.update.failed,
}

function percent(downloaded: number, total: number | null) {
  return total ? ` ${Math.min(100, Math.round((downloaded / total) * 100))}%` : ""
}

export function UpdateCard() {
  const status = useUpdateStore(s => s.status)
  const update = useUpdateStore(s => s.update)
  const progress = useUpdateStore(s => s.progress)
  const failed = useUpdateStore(s => s.failed)
  const error = useUpdateStore(s => s.error)
  const inPlace = useUpdateStore(s => s.info?.updatesInPlace ?? false)
  const version = update?.version ?? ""

  const message = {
    idle: null,
    checking: text.update.checking,
    upToDate: text.update.upToDate,
    available: text.update.available(version),
    downloading:
      text.update.downloading(version) +
      (progress ? percent(progress.downloaded, progress.total) : ""),
    ready: text.update.ready(version),
    restarting: text.update.restarting,
    disabled: text.update.disabled,
    error: error
      ? text.withReason(FAILED[failed ?? "install"], error)
      : FAILED[failed ?? "install"],
  }[status]

  const busy = status === "checking" || status === "downloading" || status === "restarting"
  const disabled = status === "disabled"

  return (
    <Panel aria-label={text.update.title}>
      <CardHeader title={text.update.title}>
        <span className="text-[12px] text-muted">{text.update.hint}</span>
        <SubpageLink to={SUBPAGES.changelog} label={text.changelog.title} />
      </CardHeader>
      {message && <StatusDot tone={TONE[status]}>{message}</StatusDot>}
      {update?.notes && (status === "available" || status === "ready") && (
        <p className="glass-inset whitespace-pre-wrap rounded-[12px] bg-surface-secondary px-3 py-2 text-[12px]">
          {update.notes}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          isDisabled={busy || disabled}
          onPress={() => useUpdateStore.getState().check()}
          className="gap-1.5 px-3 font-normal text-[13px]"
        >
          <RotateCw
            aria-hidden
            className={cn("m-0 size-[15px]", busy && "animate-spin motion-reduce:animate-none")}
          />
          {text.update.check}
        </Button>
        {canInstall({ status, failed }) && (
          <Button
            onPress={() => useUpdateStore.getState().install()}
            className="px-3 font-normal text-[13px]"
          >
            {inPlace ? text.update.restart : text.update.openPage}
          </Button>
        )}
      </div>
    </Panel>
  )
}
