// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { AlertDialog, Button, toast } from "@heroui/react"
import { useEffect, useState } from "react"
import { text } from "@/i18n"
import { toBackendError } from "@/lib/backend"
import { formatDateTime } from "@/lib/format"
import { useWishStore } from "@/stores/wishStore"
import { useWishViewsStore } from "@/stores/wishViewsStore"

const t = text.wishes
const RADIANT = { mark: true, unmark: false, restore: null } as const
const TITLES = {
  mark: t.full.markRadiance,
  unmark: t.full.markWon,
  restore: t.full.restoreRadiance,
} as const

function failed(reason: string) {
  toast(t.full.markFailed, { description: reason, variant: "danger", timeout: 0 })
}

/** Asks before a five-star's Capturing Radiance is changed, from the full records or a pool card. */
export function RadianceDialog() {
  const ask = useWishViewsStore(s => s.radianceAsk)
  const [busy, setBusy] = useState(false)
  // The last one stays drawn while the dialog fades out.
  const [shown, setShown] = useState(ask)
  if (ask && ask !== shown) setShown(ask)
  const close = () => useWishViewsStore.getState().askRadiance(null)
  // A question left open goes with the view: the next may be of another account.
  useEffect(() => {
    return () => useWishViewsStore.getState().askRadiance(null)
  }, [])
  const confirm = () => {
    if (!ask) return
    setBusy(true)
    useWishStore
      .getState()
      .markRadiance(ask.id, RADIANT[ask.edit])
      .then(
        took => {
          close()
          if (!took) failed(t.full.markGone)
        },
        (error: unknown) => {
          close()
          failed(toBackendError(error).message)
        },
      )
      .finally(() => setBusy(false))
  }
  return (
    <AlertDialog
      isOpen={ask !== null}
      onOpenChange={open => {
        if (!open && !busy) close()
      }}
    >
      <AlertDialog.Backdrop isKeyboardDismissDisabled={busy}>
        <AlertDialog.Container>
          <AlertDialog.Dialog aria-busy={busy || undefined}>
            <AlertDialog.Header>
              <AlertDialog.Icon status="accent" />
              <AlertDialog.Heading>{shown && TITLES[shown.edit]}</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="flex flex-col gap-1 text-[13px]">
              {shown && (
                <>
                  <p>{t.radianceAsk[shown.edit](shown.name, formatDateTime(shown.time))}</p>
                  <p className="text-muted">{t.radianceAsk.note}</p>
                </>
              )}
            </AlertDialog.Body>
            <AlertDialog.Footer>
              <Button autoFocus variant="tertiary" isDisabled={busy} onPress={close}>
                {t.radianceAsk.cancel}
              </Button>
              <Button variant="primary" isDisabled={busy} onPress={confirm}>
                {t.radianceAsk.confirm}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  )
}
