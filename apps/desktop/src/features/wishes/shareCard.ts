// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** A pool's card in the share image, down to its numbers; shareRows.ts draws its pulls. */

import { text } from "@/i18n"
import { formatNumber } from "@/lib/format"
import { radianceCount } from "./archivePresentation"
import { cardPities, cardRange, cardRate, cardStats, type PityFact, RANK_FILL } from "./cardFacts"
import type { PoolCardModel } from "./poolCards"
import { CARD_PADDING, type CardPlace, FACTS, HEAD, TOTALS } from "./shareLayout"
import type { SharePen } from "./sharePen"

const t = text.wishes
const c = t.card

/** The card's frame and everything over its pulls. */
export function drawCard(pen: SharePen, card: PoolCardModel, at: CardPlace) {
  const { x, y, width, height } = at
  pen.box(x, y, width, height, 14, "var(--surface)")
  pen.border(x, y, width, height, 14, "var(--border)")
  for (const line of [HEAD, HEAD + TOTALS, HEAD + TOTALS + FACTS]) {
    pen.box(x + 1, y + line - 1, width - 2, 1, 0, "var(--separator)")
  }
  const left = x + CARD_PADDING
  const inner = width - 2 * CARD_PADDING
  drawHead(pen, card, left, y, inner)
  drawTotals(pen, card, left, y + HEAD, inner)
  drawFacts(pen, card, left, y + HEAD + TOTALS, inner)
}

function drawHead(pen: SharePen, card: PoolCardModel, x: number, y: number, width: number) {
  pen.words(card.name, x, y + HEAD / 2, { size: 15, color: "var(--foreground)", bold: true })
  const name = pen.measure(card.name, 15, true)
  pen.words(cardRange(card), x + width, y + HEAD / 2, {
    size: 11,
    color: "var(--muted)",
    align: "right",
    max: width - name - 10,
  })
}

/** The wishes made, with Radiance's counter at the end of the line, and the two pities under them. */
function drawTotals(pen: SharePen, card: PoolCardModel, x: number, y: number, width: number) {
  const base = y + 14 + 38
  const total = formatNumber(card.total)
  pen.words(total, x, base, {
    size: 44,
    color: "var(--foreground)",
    bold: true,
    baseline: "alphabetic",
  })
  pen.words(t.row.pulls(card.total), x + pen.measure(total, 44, true) + 6, base, {
    size: 14,
    color: "var(--muted)",
    baseline: "alphabetic",
  })
  let right = x + width
  if (card.radiance) {
    const count = radianceCount(card.radiance) ?? `· ${t.archive.pending}`
    const label = `${t.tags.radiance} ${count}`
    const wide = pen.measure(label, 11) + 18
    right -= wide
    pen.border(right, y + 24, wide, 25, 12.5, "var(--fate-line)")
    pen.box(right, y + 24, wide, 25, 12.5, ["var(--fate-bg-from)", "var(--fate-bg-to)"])
    pen.words(label, right + 9, y + 37, { size: 11, color: "var(--fate-fg)" })
    right -= 6
  }
  // What the pool has come to, as a finished novice wish.
  for (const { label } of card.chips.filter(chip => chip.tone === "plain")) {
    const wide = pen.measure(label, 11) + 18
    right -= wide
    pen.border(right, y + 24, wide, 25, 12.5, "var(--border)")
    pen.words(label, right + 9, y + 37, { size: 11, color: "var(--muted)" })
    right -= 6
  }
  const half = (width - 8) / 2
  for (const [index, pity] of cardPities(card).entries()) {
    drawPity(pen, pity, x + index * (half + 8), y + 68, half)
  }
}

function drawPity(pen: SharePen, pity: PityFact, x: number, y: number, width: number) {
  const height = 32
  const middle = y + height / 2
  const words = (label: string, value: string) => {
    pen.words(pity.label, x + 10, middle, { size: 12, color: label })
    const style = { size: 14, color: value, bold: true, align: "right" } as const
    pen.words(String(pity.value), x + width - 10, middle, style)
  }
  pen.box(x, y, width, height, 8, "var(--deck-track)")
  words("var(--muted)", pen.textOf(pity.tone))
  const filled = pity.of === undefined ? 0 : Math.min(1, pity.value / pity.of) * width
  if (filled === 0) return
  pen.clip(x, y, width, height, 8, () => {
    pen.clip(x, y, filled, height, 0, () => {
      pen.box(x, y, filled, height, 0, pity.fill)
      words(pity.on, pity.on)
    })
  })
}

/** The averages and extremes in boxes, and each rank's share under them. */
function drawFacts(pen: SharePen, card: PoolCardModel, x: number, y: number, width: number) {
  const stats = cardStats(card)
  const wide = (width - (stats.length - 1) * 6) / stats.length
  for (const [index, stat] of stats.entries()) {
    const at = x + index * (wide + 6)
    pen.box(at, y + 14, wide, 56, 8, "var(--surface-secondary)")
    const max = wide - 14
    pen.words(stat.label, at + 10, y + 32, { size: 11, color: "var(--muted)", max })
    pen.words(stat.value, at + 10, y + 57, {
      size: 15,
      color: stat.tone ? pen.textOf(stat.tone) : "var(--foreground)",
      bold: true,
      baseline: "alphabetic",
    })
    pen.words(t.row.pulls(stat.value), at + 14 + pen.measure(stat.value, 15, true), y + 57, {
      size: 11,
      color: "var(--muted)",
      baseline: "alphabetic",
    })
  }
  drawRatio(pen, card, x, y + 78, width)
}

function drawRatio(pen: SharePen, card: PoolCardModel, x: number, y: number, width: number) {
  pen.box(x, y, width, 56, 8, "var(--surface-secondary)")
  const left = x + 12
  const inner = width - 24
  const bar = inner - (card.counts.length - 1) * 2
  const least = 3
  // Every rank keeps its sliver; the rest is shared out by count.
  const shared = bar - card.counts.length * least
  let at = left
  pen.clip(left, y + 11, inner, 8, 4, () => {
    for (const { rank, count } of card.counts) {
      const wide = least + (shared * count) / card.total
      pen.box(at, y + 11, wide, 8, 0, RANK_FILL[rank] ?? "var(--muted)")
      at += wide + 2
    }
  })
  const entries = (rates: boolean) => {
    const list = card.counts.map(({ rank, count }) => {
      const parts = [
        { value: c.rank(rank), size: 12, color: "var(--muted)", bold: false },
        { value: formatNumber(count), size: 12, color: "var(--foreground)", bold: true },
        { value: rates ? cardRate(card, count) : "", size: 11, color: "var(--muted)", bold: false },
      ]
        .filter(part => part.value)
        .map(part => ({ ...part, wide: pen.measure(part.value, part.size, part.bold) }))
      return { rank, parts, wide: parts.reduce((sum, part) => sum + part.wide + 5, 8) }
    })
    const used = list.reduce((sum, item) => sum + item.wide, 0)
    return { list, gap: (inner - used) / Math.max(1, list.length - 1) }
  }
  // Four ranks with long counts have no room for their shares.
  const full = entries(true)
  const { list: legend, gap } = full.gap >= 4 ? full : entries(false)
  at = left
  for (const { rank, parts, wide } of legend) {
    pen.box(at, y + 34, 8, 8, 2, RANK_FILL[rank] ?? "var(--muted)")
    let word = at + 13
    for (const part of parts) {
      pen.words(part.value, word, y + 38, part)
      word += part.wide + 5
    }
    at += wide + gap
  }
}
