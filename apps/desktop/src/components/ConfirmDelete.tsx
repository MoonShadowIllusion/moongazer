// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { AlertDialog, Button } from "@heroui/react"
import { type ReactNode, useEffect, useState } from "react"
import { text } from "@/i18n"
import { useFitWidth } from "@/lib/useFitWidth"

/** How long the delete button stays disabled, against a hasty click. */
const DELETE_DELAY_S = 3

type Props = {
  open: boolean
  title: string
  children: ReactNode
  /** What the button says when the delete goes by another name. */
  action?: string
  /** An explicit typed confirmation can replace the countdown. */
  canConfirm?: boolean
  busy?: boolean
  /** Called with true for the delete button, false for cancel, Esc or a click outside. */
  onAnswer: (remove: boolean) => void
}

/** Asks before a delete, which cannot be undone; its delete button counts down first. */
export function ConfirmDelete({
  open,
  title,
  children,
  action = text.confirmDelete.delete,
  canConfirm,
  busy = false,
  onAnswer,
}: Props) {
  const [left, setLeft] = useState(DELETE_DELAY_S)
  // Set back during render, so a dialog opened again never shows the button enabled.
  const [wasOpen, setWasOpen] = useState(open)
  const fit = useFitWidth()
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setLeft(DELETE_DELAY_S)
  }
  useEffect(() => {
    if (!open || canConfirm !== undefined || left === 0) return
    const timer = setTimeout(() => setLeft(left - 1), 1000)
    return () => clearTimeout(timer)
  }, [open, left, canConfirm])
  const enabled = !busy && (canConfirm ?? left === 0)
  return (
    <AlertDialog
      isOpen={open}
      onOpenChange={next => {
        if (!next && !busy) onAnswer(false)
      }}
    >
      {/* Esc cancels: the handler above runs on any dismissal. */}
      <AlertDialog.Backdrop isKeyboardDismissDisabled={busy}>
        <AlertDialog.Container>
          <AlertDialog.Dialog aria-busy={busy || undefined}>
            <AlertDialog.Header>
              <AlertDialog.Icon status="danger" />
              <AlertDialog.Heading>{title}</AlertDialog.Heading>
            </AlertDialog.Header>
            <AlertDialog.Body className="text-[13px]">{children}</AlertDialog.Body>
            <AlertDialog.Footer>
              <Button
                autoFocus
                variant="tertiary"
                isDisabled={busy}
                onPress={() => onAnswer(false)}
              >
                {text.confirmDelete.cancel}
              </Button>
              {/* The countdown is at its end, so the button narrows from there. */}
              <Button
                data-fit="start"
                variant="danger"
                isDisabled={!enabled}
                onPress={() => enabled && onAnswer(true)}
                className="tabular"
              >
                <span ref={fit} className="mg-fit">
                  {canConfirm === undefined && left > 0
                    ? text.confirmDelete.countdown(action, left)
                    : action}
                </span>
              </Button>
            </AlertDialog.Footer>
          </AlertDialog.Dialog>
        </AlertDialog.Container>
      </AlertDialog.Backdrop>
    </AlertDialog>
  )
}
