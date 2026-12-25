// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

/** A card's pulls in the share image, in the view picked for it: a grid, lanes or bars, as on the page. */

import { initial } from "@/components/GameIcon"
import { luckOf, type Tag } from "@/domain/wishes"
import { text } from "@/i18n"
import { formatNumber } from "@/lib/format"
import { LUCK_TEXT, LUCK_TONES } from "./items"
import { LANE_MID, LANE_PAD, laneMarks, laneTicks } from "./laneMarks"
import { markOf } from "./PullTag"
import type { CardPull, PoolCardModel } from "./poolCards"
import {
  CARD_PADDING,
  type CardPlace,
  CELL,
  CELL_GAP,
  COLUMN,
  FOOT_LINE,
  type Spot,
} from "./shareLayout"
import { NAME_LINE, PITY, ROW, type ShareItem, type ShareList } from "./shareList"
import type { SharePen } from "./sharePen"

const t = text.wishes
const a = t.archive

/** A featured pull's mark, gold or Radiance's own colors: solid on a picture's corner, washed out beside a name. */
const MARKS = {
  up: {
    label: t.tags.up,
    corner: { fill: "var(--deck-gold)", ink: "rgb(0 0 0 / 0.85)" },
    tag: { fill: "var(--gold-bg)", ink: "var(--gold-fg)" },
  },
  radiance: {
    label: t.tags.radianceShort,
    corner: { fill: ["var(--fate-from)", "var(--fate-to)"], ink: "var(--fate-ink)" },
    tag: { fill: ["var(--fate-bg-from)", "var(--fate-bg-to)"], ink: "var(--fate-fg)" },
  },
} as const

type Icons = Map<string, HTMLImageElement>

/** The list's axis or heading and its pulls; the notes under them are drawNotes'. */
export function drawPulls(
  pen: SharePen,
  card: PoolCardModel,
  { view, items, nameLines }: ShareList,
  at: CardPlace,
  icons: Icons,
) {
  const longest = items.reduce((max, item) => Math.max(max, item.count), card.of)
  if (view === "list") drawAxis(pen, at.list, longest)
  if (view === "bar") drawScale(pen, at.list, longest)
  for (const [i, item] of items.entries()) {
    const spot = at.items[i]
    if (!spot) continue
    if (view === "list") {
      if (i > 0) pen.box(spot.x, spot.y - 1, COLUMN, 1, 0, "var(--separator)")
      drawRun(pen, card, item, spot, longest, icons)
    }
    if (view === "bar") drawBar(pen, card, item, spot, longest, icons)
    if (view === "grid" && item.pull)
      drawCell(pen, item.pull, item.count, card.of, spot, nameLines, icons)
  }
}

export function drawNotes(pen: SharePen, notes: readonly string[], at: CardPlace) {
  for (const [i, note] of notes.entries()) {
    pen.words(note, at.x + at.width / 2, at.foot.y + (i + 0.5) * FOOT_LINE, {
      size: 11,
      color: "var(--muted)",
      align: "center",
      max: at.width - 2 * CARD_PADDING,
    })
  }
}

function drawIcon(pen: SharePen, pull: CardPull, { x, y }: Spot, size: number, icons: Icons) {
  const { rank, name, icon } = pull
  const image = icon ? icons.get(icon) : undefined
  pen.box(x, y, size, size, 0, [`var(--rarity-${rank}-from)`, `var(--rarity-${rank}-to)`])
  if (image) pen.ctx.drawImage(image, x, y, size, size)
  else {
    pen.words(initial(name) ?? "", x + size / 2, y + size / 2, {
      size: size > 40 ? 13 : 10,
      color: "rgb(255 255 255 / 0.85)",
      bold: true,
      align: "center",
    })
  }
}

/** The mark with its right end at `right`; how wide it came out. */
function drawMark(pen: SharePen, tag: Tag | undefined, right: number, y: number, corner: boolean) {
  const kind = markOf(tag)
  if (!kind) return 0
  const { label, ...looks } = MARKS[kind]
  const { fill, ink } = corner ? looks.corner : looks.tag
  const wide = pen.measure(label, 10, true) + (corner ? 8 : 10)
  pen.box(right - wide, y, wide, 15, corner ? [0, 0, 0, 6] : 6, fill)
  pen.words(label, right - wide / 2, y + 8, { size: 10, color: ink, bold: true, align: "center" })
  return wide
}

function drawCell(
  pen: SharePen,
  pull: CardPull,
  count: number,
  of: number,
  { x, y }: Spot,
  lines: number,
  icons: Icons,
) {
  const middle = x + CELL / 2
  const max = CELL + CELL_GAP - 2
  pen.clip(x, y, CELL, CELL, 8, () => {
    drawIcon(pen, pull, { x, y }, CELL, icons)
    drawMark(pen, pull.tag, x + CELL, y, true)
  })
  const below = y + CELL + 2
  for (const [i, line] of wrapName(pen, pull.name, lines, max).entries()) {
    const style = { size: 11, color: "var(--muted)", align: "center", max } as const
    pen.words(line, middle, below + NAME_LINE * (i + 0.5), style)
  }
  const wide = Math.max(32, pen.measure(String(count), 13, true) + 12)
  const top = below + lines * NAME_LINE + 2
  pen.box(middle - wide / 2, top, wide, PITY, 6, pen.fillOf(LUCK_TONES[luckOf(count, of)]))
  pen.words(String(count), middle, top + PITY / 2, {
    size: 13,
    color: "var(--foreground)",
    bold: true,
    align: "center",
  })
}

/** A name over at most `most` lines, broken after spaces and middle dots; the last takes what is left. */
function wrapName(pen: SharePen, name: string, most: number, max: number): string[] {
  const lines = [""]
  for (const word of name.split(/(?<=[ ·])/)) {
    const line = lines.at(-1) ?? ""
    const longer = line + word
    if (line && lines.length < most && pen.measure(longer.trimEnd(), 11) > max) lines.push(word)
    else lines[lines.length - 1] = longer
  }
  return lines.map(line => line.trimEnd())
}

const stepOf = (longest: number) => (longest > 1 ? (COLUMN - 2 * LANE_PAD) / (longest - 1) : 0)

/** The wishes' numbers over the lanes. */
function drawAxis(pen: SharePen, { x, y }: Spot, longest: number) {
  const ticks = laneTicks(longest, COLUMN)
  for (const [i, tick] of ticks.entries()) {
    const [at, align] =
      i === 0
        ? ([x, "left"] as const)
        : i === ticks.length - 1
          ? ([x + COLUMN, "right"] as const)
          : ([x + LANE_PAD + (tick - 1) * stepOf(longest), "center"] as const)
    pen.words(String(tick), at, y + 4, { size: 10, color: "var(--muted)", align })
  }
}

/** A run to one of the top rank: what it ended in, and a lane of every wish in it. */
function drawRun(
  pen: SharePen,
  card: PoolCardModel,
  { pull, count, edge, start }: ShareItem,
  { x, y }: Spot,
  longest: number,
  icons: Icons,
) {
  const line = y + 8 + ROW.icon / 2
  // As wide as the plural, so the numbers of all rows line up.
  const unit = pen.measure(t.row.pulls(2), 11) + 2
  drawLeading(pen, pull, { x, y: y + 8 }, icons)
  pen.words(t.row.pulls(count), x + COLUMN - unit + 2, line, { size: 11, color: "var(--muted)" })
  pen.words(formatNumber(count), x + COLUMN - unit, line, {
    size: 14,
    color: pull ? pen.textOf(LUCK_TEXT[luckOf(count, card.of)]) : "var(--foreground)",
    bold: true,
    align: "right",
  })
  const right = x + COLUMN - unit - 34
  const mark = drawMark(pen, pull?.tag, right, line - 7.5, false)
  const from = edge ? pen.measure(a.archiveEdge, 11) + 8 : 0
  const last = card.top
  const name = pull?.name ?? (card.novice ? t.row.made : t.card.afterLast(t.card.rank(last)))
  const left = x + ROW.icon + 8
  const max = right - mark - 8 - from - left
  pen.words(name, left, line, { size: 13, color: inkOf(pull), max })
  if (edge) {
    const after = left + Math.min(max, pen.measure(name, 13)) + 8
    pen.words(a.archiveEdge, after, line, { size: 11, color: "var(--muted)" })
  }
  drawLane(pen, card, pull, start, count, { x, y: y + 8 + ROW.icon + 6 }, stepOf(longest))
}

const inkOf = (pull: CardPull | undefined) => (pull ? "var(--foreground)" : "var(--muted)")

/** The pull's icon, or a clock for the run still going (Lucide's, as on the page). */
function drawLeading(pen: SharePen, pull: CardPull | undefined, at: Spot, icons: Icons) {
  const { ctx } = pen
  if (pull) {
    pen.clip(at.x, at.y, ROW.icon, ROW.icon, 7, () => drawIcon(pen, pull, at, ROW.icon, icons))
    return
  }
  ctx.save()
  ctx.translate(at.x + 5, at.y + 5)
  ctx.scale(16 / 24, 16 / 24)
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  const clock = new Path2D("M12 6v6l4 2M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0")
  pen.stroke(clock, "var(--muted)", 2)
  ctx.restore()
}

function drawLane(
  pen: SharePen,
  card: PoolCardModel,
  pull: CardPull | undefined,
  start: number,
  count: number,
  at: Spot,
  step: number,
) {
  const { ctx } = pen
  const end = LANE_PAD + Math.max(0, count - 1) * step
  ctx.save()
  ctx.translate(at.x, at.y)
  pen.box(LANE_PAD, LANE_MID - 0.5, COLUMN - 2 * LANE_PAD, 1, 0, "var(--separator)")
  ctx.globalAlpha = 0.55
  if (count > 1) pen.box(LANE_PAD, LANE_MID - 0.5, end - LANE_PAD, 1, 0, "var(--muted)")
  ctx.globalAlpha = 1
  ctx.lineCap = "round"
  const marks = laneMarks(card.pulls, card.top, start, start + count, step)
  pen.stroke(new Path2D(marks.dot), "var(--accent-text)", 1.8)
  pen.stroke(new Path2D(marks.tick3), "var(--accent-text)", 2.3)
  pen.stroke(new Path2D(marks.tick4), "var(--purple-fg)", 2.3)
  pen.stroke(new Path2D(marks.unknown), "var(--muted)", 1.5)
  if (pull) {
    const ink = card.top === 5 ? "var(--gold-fg)" : "var(--purple-fg)"
    const tail = Math.min(end - LANE_PAD, COLUMN * 0.08)
    const faded = (share: number) => `color-mix(in srgb, ${ink} ${share}%, transparent)`
    // From 1%: none at all would lose the color on the way.
    if (tail > 0) pen.box(end - tail, LANE_MID - 1, tail, 2, 0, [faded(1), faded(55)])
    ctx.fillStyle = pen.color(ink)
    ctx.fill(new Path2D(card.top === 5 ? marks.star5 : marks.star4))
  }
  ctx.restore()
}

function drawScale(pen: SharePen, { x, y }: Spot, longest: number) {
  const style = { size: 11, color: "var(--muted)" }
  pen.words(a.intervals, x, y + 5, style)
  pen.words(a.barScale(longest), x + COLUMN, y + 5, { ...style, align: "right" })
}

/** The wishes a pull took as a bar, under its version when that starts with it. */
function drawBar(
  pen: SharePen,
  card: PoolCardModel,
  { pull, count, edge, version }: ShareItem,
  { x, y }: Spot,
  longest: number,
  icons: Icons,
) {
  let top = y
  if (version) {
    pen.words(version, x, y + 14, { size: 11, color: "var(--muted)" })
    const after = pen.measure(version, 11) + 8
    pen.box(x + after, y + 14, COLUMN - after, 1, 0, "var(--separator)")
    top += ROW.version
  }
  if (!pull) pen.box(x - 8, top, COLUMN + 16, ROW.current - 4, 8, "var(--surface-secondary)")
  const icon = top + (pull ? 5 : 7)
  drawLeading(pen, pull, { x, y: icon }, icons)
  const left = x + ROW.icon + 8
  const right = x + COLUMN - 44
  const mark = drawMark(pen, pull?.tag, right, icon + 1, false)
  pen.words(pull?.name ?? a.currentInterval, left, icon + 8.5, {
    size: 13,
    color: inkOf(pull),
    max: right - mark - 6 - left,
  })
  const wide = right - left
  const ink = !pull ? "var(--accent-text)" : card.top === 5 ? "var(--gold-fg)" : "var(--purple-fg)"
  pen.box(left, icon + 21, wide, 5, 2.5, "var(--separator)")
  pen.clip(left, icon + 21, wide, 5, 2.5, () => {
    pen.box(left, icon + 21, (wide * count) / longest, 5, 2.5, ink)
  })
  pen.words(`${edge ? "≥" : ""}${formatNumber(count)}`, x + COLUMN, icon + 13, {
    size: 14,
    color: "var(--foreground)",
    bold: true,
    align: "right",
  })
}
