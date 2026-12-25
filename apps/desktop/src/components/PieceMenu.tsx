// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Dropdown } from "@heroui/react"
import { type MouseEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from "react"
import type { Artifact } from "@/domain/good"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { MenuHighlight } from "./MenuHighlight"
import { ingameActions, type PieceAction } from "./pieceActions"

const t = text.ingame.piece
const NONE: readonly PieceAction[] = []

type Props = {
  /** None where a slot is empty: then there is no menu. */
  artifact: Artifact | undefined
  /** What the page has for it, before what can be done in the game. */
  actions?: readonly PieceAction[]
  className?: string
  children: ReactNode
}

/** An artifact's row or card with its right-click menu. */
export function PieceMenu({ artifact, actions = NONE, className, children }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLSpanElement>(null)
  const [at, setAt] = useState<{ left: number; top: number } | null>(null)
  const [ingame, setIngame] = useState(NONE)
  const [open, setOpen] = useState(false)
  // The open menu leaves the page inert and closes on the main button only. On
  // the way down, so that the click that opens it is not heard.
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    document.addEventListener("contextmenu", close, true)
    return () => document.removeEventListener("contextmenu", close, true)
  }, [open])
  const openMenu = (event: MouseEvent) => {
    // Clicks in the menu, elsewhere in the document, arrive here as well.
    if (!artifact || !box.current?.contains(event.target as Node)) return
    const around = box.current.getBoundingClientRect()
    const found = ingameActions(artifact)
    if (actions.length + found.length === 0) return
    event.preventDefault()
    setIngame(found)
    setAt({ left: event.clientX - around.left, top: event.clientY - around.top })
    setOpen(true)
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the menu is for the pointer only
    <div ref={box} onContextMenu={openMenu} className={cn("relative", className)}>
      {children}
      {at && (
        <>
          <span ref={anchor} aria-hidden className="absolute size-0" style={at} />
          <Menu anchor={anchor} open={open} onOpenChange={setOpen} {...{ actions, ingame }} />
        </>
      )}
    </div>
  )
}

type MenuProps = {
  anchor: RefObject<HTMLElement | null>
  open: boolean
  onOpenChange: (open: boolean) => void
  actions: readonly PieceAction[]
  ingame: readonly PieceAction[]
}

/** As the guides' menu: not inside a Dropdown, so its classes are given here. */
function Menu({ anchor, open, onOpenChange, actions, ingame }: MenuProps) {
  const groups = [
    { id: "page", label: t.menu, actions },
    { id: "ingame", label: t.ingame, actions: ingame },
  ].filter(group => group.actions.length > 0)
  return (
    <Dropdown.Popover
      triggerRef={anchor}
      isOpen={open}
      onOpenChange={onOpenChange}
      placement="bottom start"
      offset={2}
      className="dropdown__popover pop pop--menu min-w-36"
    >
      <MenuHighlight />
      <Dropdown.Menu
        aria-label={t.menu}
        autoFocus="first"
        className="dropdown__menu text-[13px]"
        onAction={key => {
          onOpenChange(false)
          ;[...actions, ...ingame].find(({ id }) => id === key)?.onAction()
        }}
      >
        {groups.map((group, index) => (
          <Dropdown.Section
            key={group.id}
            id={group.id}
            aria-label={group.label}
            className={index > 0 ? "mt-1 border-(--separator) border-t pt-1" : undefined}
          >
            {group.actions.map(({ id, icon: Icon, label }) => (
              <Dropdown.Item key={id} id={id} textValue={label}>
                <span className="flex items-center gap-2">
                  <Icon aria-hidden size={14} className="flex-none text-muted" />
                  {label}
                </span>
              </Dropdown.Item>
            ))}
          </Dropdown.Section>
        ))}
      </Dropdown.Menu>
    </Dropdown.Popover>
  )
}
