// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Button, Popover } from "@heroui/react"
import { ChevronDown } from "lucide-react"
import { useRef, useState } from "react"
import { TickBox } from "@/components/CheckboxField"
import { EmptyLine } from "@/components/EmptyState"
import { SearchBox } from "@/components/SearchBox"
import { Tip } from "@/components/Tip"
import { text } from "@/i18n"
import { useGearViewStore } from "@/stores/gearViewStore"
import { Face } from "./Face"
import type { ValuedWearer } from "./values"

const t = text.gear.value

/** "Characters [All v]": the characters artifacts are valued for; none picked counts everyone. */
export function WearerPicker({ wearers }: { wearers: readonly ValuedWearer[] }) {
  const stored = useGearViewStore(s => s.valuedFor)
  const [query, setQuery] = useState("")
  const dialog = useRef<HTMLElement>(null)
  const { setValuedFor } = useGearViewStore.getState()
  // Picks of another account's characters are not shown, and go with the first change.
  const picks = wearers.flatMap(({ character }) =>
    stored.includes(character.key) ? [character.key] : [],
  )
  const needle = query.trim().toLowerCase()
  const listed = wearers.filter(wearer => wearer.name.toLowerCase().includes(needle))
  const toggle = (key: string) =>
    setValuedFor(picks.includes(key) ? picks.filter(pick => pick !== key) : [...picks, key])
  return (
    <Popover>
      <Button
        variant="ghost"
        className="btn-own-bg group h-9 min-w-0 gap-1.5 rounded-[8px] border border-(--field-border) bg-(--field-background) pr-2 pl-2.5 font-normal text-[13px] text-foreground"
      >
        <span className="text-muted">{t.valuedFor}</span>
        <span className="tabular">
          {picks.length === 0 ? t.everyone : t.valuedForCount(picks.length)}
        </span>
        <ChevronDown aria-hidden className="mg-chev size-3.5 flex-none text-muted" />
      </Button>
      <Popover.Content placement="bottom end" offset={6} className="pop w-[300px]">
        <Popover.Dialog
          ref={dialog}
          aria-label={t.valuedForLabel}
          className="pop-pad flex flex-col gap-2 p-3 text-[13px] outline-none"
        >
          <p className="text-[12px] text-muted">{t.valuedForLine}</p>
          <div className="flex items-center gap-2">
            <SearchBox
              value={query}
              label={t.searchCharacter}
              onChange={setQuery}
              className="w-auto min-w-0 flex-1"
            />
            <Button
              variant="tertiary"
              isDisabled={picks.length === 0}
              onPress={() => {
                // Its own press disables it; the focus it held would leave the popover, and
                // Esc would no longer close it.
                dialog.current?.focus({ preventScroll: true })
                setValuedFor([])
              }}
              size="sm"
              className="flex-none"
            >
              {t.everyone}
            </Button>
          </div>
          {listed.length === 0 ? (
            <EmptyLine>{t.noCharacter}</EmptyLine>
          ) : (
            <ul className="-mx-1 flex max-h-[320px] flex-col overflow-y-auto px-1">
              {listed.map(wearer => {
                const { key } = wearer.character
                const checked = picks.includes(key)
                return (
                  <li key={key}>
                    {/* `relative` keeps the hidden checkbox in its row: placed by the popover,
                        it would not scroll with the list; focusing it would scroll the window. */}
                    <label className="group relative flex cursor-pointer select-none items-center gap-2 rounded-[6px] px-1.5 py-1 hover:bg-default has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-(--focus)">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggle(key)}
                        className="sr-only"
                      />
                      <TickBox checked={checked} />
                      <Face characterKey={key} className="size-6 text-[10px]" />
                      <Tip whenCut content={wearer.name} className="min-w-0 flex-1 truncate">
                        {wearer.name}
                      </Tip>
                    </label>
                  </li>
                )
              })}
            </ul>
          )}
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  )
}
