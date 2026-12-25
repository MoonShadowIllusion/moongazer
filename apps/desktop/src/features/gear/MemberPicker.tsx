// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button, Popover } from "@heroui/react"
import { type ReactNode, useState } from "react"
import { EmptyLine } from "@/components/EmptyState"
import { SearchBox } from "@/components/SearchBox"
import { Tip } from "@/components/Tip"
import { characterData } from "@/domain/names"
import { text } from "@/i18n"
import { Face } from "./Face"

type Props = {
  label: string
  /** The characters to pick from. */
  characterKeys: readonly string[]
  onPick: (characterKey: string) => void
  /** The look of the button that opens it, and what is in it. */
  className: string
  children: ReactNode
}

/** A button that opens the list of characters, to pick one of them. */
export function MemberPicker({ label, characterKeys, onPick, className, children }: Props) {
  const [open, setOpen] = useState(false)
  return (
    <Popover isOpen={open} onOpenChange={setOpen}>
      <Button variant="ghost" aria-label={label} className={className}>
        {children}
      </Button>
      <Popover.Content placement="bottom" offset={6} className="pop w-[260px]">
        <Popover.Dialog
          aria-label={label}
          className="pop-pad flex flex-col gap-2 p-3 text-[13px] outline-none"
        >
          <Choices
            characterKeys={characterKeys}
            onPick={key => {
              setOpen(false)
              onPick(key)
            }}
          />
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  )
}

function Choices({ characterKeys, onPick }: Pick<Props, "characterKeys" | "onPick">) {
  const [query, setQuery] = useState("")
  const needle = query.trim().toLowerCase()
  const listed = characterKeys
    .map(key => ({ key, name: characterData(key).name }))
    .filter(({ name }) => name.toLowerCase().includes(needle))
  return (
    <>
      <SearchBox
        value={query}
        label={text.gear.rail.search}
        onChange={setQuery}
        className="w-auto"
      />
      {listed.length === 0 ? (
        <EmptyLine>{text.gear.rail.none}</EmptyLine>
      ) : (
        <ul className="-mx-1 flex max-h-[320px] flex-col overflow-y-auto px-1">
          {listed.map(({ key, name }) => (
            <li key={key}>
              <button
                type="button"
                onClick={() => onPick(key)}
                className="flex w-full cursor-pointer items-center gap-2 rounded-[6px] px-1.5 py-1 text-left hover:bg-default focus-visible:outline-2 focus-visible:outline-(--focus) focus-visible:-outline-offset-2"
              >
                <Face characterKey={key} className="size-7 text-[11px]" />
                <Tip whenCut content={name} className="min-w-0 flex-1 truncate">
                  {name}
                </Tip>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
