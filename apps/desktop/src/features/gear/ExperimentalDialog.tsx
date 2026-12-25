// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { AlertDialog, Button } from "@heroui/react"
import { useEffect, useState } from "react"
import { text } from "@/i18n"
import { readStored, writeStored } from "@/lib/storage"
import { useFitWidth } from "@/lib/useFitWidth"

const t = text.gear.experimental
/** Written once the player has chosen not to see the notice again. */
const TOLD_KEY = "moongazer:gear:toldExperimental"
/** How long the notice is shown before it can be turned off for good. */
const WAIT_SECONDS = 10
/**
 * Set by OK or Esc: hidden until the app starts again. Pages stay mounted once visited, so
 * "each time the page opens" would depend on how many pages were seen in between.
 */
let closedThisRun = false

/**
 * Says, once each time the app runs, that the page is experimental, until the player turns it
 * off; that button counts down first.
 */
export function ExperimentalDialog() {
  const [open, setOpen] = useState(() => !closedThisRun && readStored(TOLD_KEY) === null)
  const [left, setLeft] = useState(WAIT_SECONDS)
  const fit = useFitWidth()
  useEffect(() => {
    if (!open || left === 0) return
    const timer = setTimeout(() => setLeft(left - 1), 1000)
    return () => clearTimeout(timer)
  }, [open, left])
  const close = () => {
    closedThisRun = true
    setOpen(false)
  }
  const neverAgain = () => {
    if (left > 0) return
    writeStored(TOLD_KEY, "yes")
    setOpen(false)
  }
  return (
    <AlertDialog
      isOpen={open}
      onOpenChange={next => {
        if (!next) close()
      }}
    >
      {/* Esc closes it for this time only, like OK. */}
      <AlertDialog.Backdrop isKeyboardDismissDisabled={false}>
        <AlertDialog.Container>
          <AlertDialog.Dialog>
            <AlertDialog.Header>
              <AlertDialog.Icon status="accent" />
              <AlertDialog.Heading>{t.title}</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="text-[13px]">
              <p>{t.body}</p>
            </AlertDialog.Body>
            <AlertDialog.Footer>
              {/* The countdown is at its end, so the button narrows from there. */}
              <Button
                data-fit="start"
                variant="tertiary"
                isDisabled={left > 0}
                onPress={neverAgain}
                className="tabular"
              >
                <span ref={fit} className="mg-fit">
                  {left > 0 ? t.neverAgainIn(left) : t.neverAgain}
                </span>
              </Button>
              <Button autoFocus variant="primary" onPress={close}>
                {t.ok}
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  )
}
