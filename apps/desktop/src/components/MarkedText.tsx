// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { cn } from "@/lib/cn"

/** The colors `[name]…[/]` gives a part, named as `Tag`'s tones. */
const COLORS: Record<string, string> = {
  ok: "text-(--ok)",
  warn: "text-(--warn)",
  err: "text-(--err)",
  accent: "text-(--accent-text)",
  gold: "text-(--gold-fg)",
  purple: "text-(--purple-fg)",
  muted: "text-muted",
}

/** In the i18n text: `**` around a part makes it bold, `[name]…[/]` colors it, apart or together. */
const MARKS = /(\*\*|\[[a-z]+\]|\[\/\])/

const isMark = (part: string) =>
  part === "**" ||
  part === "[/]" ||
  (part.startsWith("[") && part.endsWith("]") && Object.hasOwn(COLORS, part.slice(1, -1)))

/** The text without its marks, for an accessible name or a key. */
export function plainText(text: string) {
  return text
    .split(MARKS)
    .filter(part => !isMark(part))
    .join("")
}

/** `text` with its marked parts in semibold, in a color, or both. */
export function MarkedText({ text }: { text: string }) {
  let bold = false
  let color: string | undefined
  const parts = []
  for (const part of text.split(MARKS)) {
    if (part === "**") bold = !bold
    else if (part === "[/]") color = undefined
    else if (isMark(part)) color = COLORS[part.slice(1, -1)]
    else if (!part) continue
    else if (bold || color) {
      parts.push(
        <span key={parts.length} className={cn(bold && "font-semibold", color)}>
          {part}
        </span>,
      )
    } else parts.push(part)
  }
  return <>{parts}</>
}
