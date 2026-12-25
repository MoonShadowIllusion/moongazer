// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { ELEMENTS, type Element } from "@/domain/elements"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { ElementIcon } from "./ElementIcon"
import { FilterChip } from "./FilterChip"

/** A tinted background and border in the element's color, on the FilterChip's ::before. */
const ELEMENT_CHIP: Record<Element, string> = {
  pyro: "before:border-(--el-pyro-line) before:bg-(--el-pyro-bg)",
  hydro: "before:border-(--el-hydro-line) before:bg-(--el-hydro-bg)",
  anemo: "before:border-(--el-anemo-line) before:bg-(--el-anemo-bg)",
  electro: "before:border-(--el-electro-line) before:bg-(--el-electro-bg)",
  dendro: "before:border-(--el-dendro-line) before:bg-(--el-dendro-bg)",
  cryo: "before:border-(--el-cryo-line) before:bg-(--el-cryo-bg)",
  geo: "before:border-(--el-geo-line) before:bg-(--el-geo-bg)",
}

type Props = {
  value: Element | null
  onPick: (element: Element | null) => void
  /** The label of a first chip for every element; without one, pressing the chosen one clears it. */
  all?: string
  /** As a FilterChip's. */
  size?: "md" | "s"
  className?: string
  /** For each element's chip. */
  chipClassName?: string
}

/** The seven elements as icons, one to be chosen; the names are read out and shown on hover. */
export function ElementFilter({ value, onPick, all, size, className, chipClassName }: Props) {
  return (
    <fieldset
      aria-label={text.characters.byElement}
      className={cn("flex flex-wrap gap-1.5", className)}
    >
      {all !== undefined && (
        <FilterChip size={size} pressed={value === null} onPress={() => onPick(null)}>
          {all}
        </FilterChip>
      )}
      {ELEMENTS.map(option => (
        <FilterChip
          key={option}
          size={size}
          pressed={value === option}
          onPress={() => onPick(all === undefined && value === option ? null : option)}
          selected={ELEMENT_CHIP[option]}
          label={text.game.elementLong(text.game.elements[option])}
          className={cn("w-9 justify-center px-0", chipClassName)}
        >
          <span aria-hidden>
            <ElementIcon element={option} className="size-[18px] text-[10px]" />
          </span>
        </FilterChip>
      ))}
    </fieldset>
  )
}
