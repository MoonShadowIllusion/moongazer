// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { Clock } from "lucide-react"
import {
  type KeyboardEvent,
  memo,
  type PointerEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react"
import { createPortal } from "react-dom"
import { GameIcon } from "@/components/GameIcon"
import { iconTone } from "@/components/RarityChip"
import { BUBBLE_CLASS, Tip } from "@/components/Tip"
import { luckOf } from "@/domain/wishes"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { formatDateTime } from "@/lib/format"
import type { Fragment, PoolPresentation } from "./archivePresentation"
import { LUCK_TEXT } from "./items"
import { LANE, laneMarks, laneTicks, LANE_MID as MID, LANE_PAD as PAD } from "./laneMarks"
import { markText, PullMark } from "./PullTag"
import type { CardPull } from "./poolCards"
import "./wishSequence.css"

const t = text.wishes.archive
/**
 * Each run to one of the top rank as a lane of every wish in it, the lanes
 * aligned by the wish's place in the run; hovering one shows what it was.
 * Adapted from Masterain98's pull request #15 to this repository.
 */
export function WishSequence({
  data,
  pulls,
  top,
  of,
  label,
  currentLabel,
}: {
  data: PoolPresentation<CardPull>
  pulls: readonly CardPull[]
  top: number
  /** The wishes the top rank comes within, for the counts' colors. */
  of: number
  label: string
  currentLabel: string
}) {
  const measure = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const node = measure.current
    if (!node) return
    const observer = new ResizeObserver(entries => {
      const entry = entries[0]
      if (entry) setWidth(entry.contentRect.width)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const scale = Math.max(data.scale, of)
  const step = scale === 1 ? 0 : (width - 2 * PAD) / (scale - 1)
  const x = (index: number) => PAD + index * step
  const ticks = laneTicks(scale, width)
  return (
    <section aria-label={t.sequence} className="pt-2">
      <div ref={measure} className="wish-seq-axis mx-4" aria-hidden>
        {width > 0 &&
          ticks.map((i, n) => (
            <span
              key={i}
              // The first and last marks sit flush with the lanes' two ends.
              className={n === 0 ? "is-first" : n === ticks.length - 1 ? "is-last" : undefined}
              style={
                n === 0 ? { left: 0 } : n === ticks.length - 1 ? { right: 0 } : { left: x(i - 1) }
              }
            >
              {i}
            </span>
          ))}
      </div>
      <ol className="flex flex-col py-1.5" aria-label={label}>
        {data.fragments.map(fragment => (
          <SequenceRow
            key={fragment.terminal?.id ?? "current"}
            fragment={fragment}
            pulls={pulls}
            top={top}
            of={of}
            currentLabel={currentLabel}
            width={width}
            step={step}
          />
        ))}
      </ol>
    </section>
  )
}

type Peek = { index: number; x: number; y: number }
function SequenceRow({
  fragment,
  pulls,
  top,
  of,
  currentLabel,
  width,
  step,
}: {
  fragment: Fragment<CardPull>
  pulls: readonly CardPull[]
  top: number
  of: number
  currentLabel: string
  width: number
  step: number
}) {
  const { start, end, terminal: item } = fragment
  const length = end - start
  const name = item?.name ?? currentLabel
  const [peek, setPeek] = useState<Peek>()
  const plot = useRef<HTMLButtonElement>(null)
  const hide = useCallback(() => setPeek(undefined), [])
  const help = useId()
  const tip = useId()
  const showing = peek !== undefined
  useEffect(() => {
    if (!showing) return
    const outside = (event: globalThis.PointerEvent) => {
      if (event.target instanceof Node && !plot.current?.contains(event.target)) hide()
    }
    window.addEventListener("scroll", hide, true)
    window.addEventListener("resize", hide)
    window.addEventListener("pointerdown", outside)
    return () => {
      window.removeEventListener("scroll", hide, true)
      window.removeEventListener("resize", hide)
      window.removeEventListener("pointerdown", outside)
    }
  }, [hide, showing])
  function show(i: number) {
    const rect = plot.current?.getBoundingClientRect()
    if (rect && i >= 0 && i < length)
      setPeek({ index: i, x: rect.left + PAD + i * step, y: rect.top })
    else hide()
  }
  function point(e: PointerEvent<HTMLButtonElement>) {
    const rect = e.currentTarget.getBoundingClientRect()
    const dx = e.clientX - rect.left - PAD
    if (step === 0 && Math.abs(dx) > PAD) return hide()
    show(step ? Math.round(dx / step) : 0)
  }
  function key(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "Escape") return hide()
    const index = peek?.index ?? 0
    const next =
      e.key === "ArrowLeft"
        ? Math.max(0, index - 1)
        : e.key === "ArrowRight"
          ? Math.min(length - 1, index + 1)
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? length - 1
              : undefined
    if (next === undefined) return
    e.preventDefault()
    show(next)
  }
  const active = peek && pulls[start + peek.index]
  return (
    <li className="flex flex-col gap-1.5 border-(--separator) border-b px-4 py-2 last:border-b-0">
      <div className="flex min-w-0 items-center gap-2 text-[13px]">
        {item ? (
          <GameIcon
            label={item.name}
            icon={item.icon}
            className={cn("size-[26px] flex-none rounded-[6px] text-[10px]", iconTone(item.rank))}
          />
        ) : (
          <Clock aria-hidden size={16} className="flex-none text-muted" />
        )}
        <span className={cn("truncate", !item && "text-muted")}>{name}</span>
        {start === 0 && <small className="flex-none text-[11px] text-muted">{t.archiveEdge}</small>}
        <span className="ml-auto flex flex-none items-center gap-1">
          {item && markText(item) && (
            <Tip content={markText(item)} className="flex">
              <PullMark pull={item} />
            </Tip>
          )}
          <span
            className={cn(
              "w-10 text-right font-semibold text-[14px] tabular",
              item && LUCK_TEXT[luckOf(length, of)],
            )}
          >
            {length}
            <small className="ml-0.5 font-normal text-[11px] text-muted">
              {text.wishes.row.pulls(length)}
            </small>
          </span>
        </span>
      </div>
      {length ? (
        <button
          type="button"
          ref={plot}
          className="wish-seq-track"
          aria-label={`${name} · ${text.wishes.calc.pulls(length)}`}
          aria-describedby={showing ? `${help} ${tip}` : help}
          onFocus={() => show(0)}
          onBlur={hide}
          onKeyDown={key}
          onClick={e => {
            if (!e.detail) show(peek?.index ?? 0)
          }}
          onPointerMove={e => {
            if (e.pointerType === "mouse") point(e)
          }}
          onPointerUp={e => {
            if (e.pointerType !== "mouse") point(e)
          }}
          onPointerLeave={e => {
            if (e.pointerType === "mouse") hide()
          }}
        >
          <Marks
            pulls={pulls}
            top={top}
            start={start}
            end={end}
            width={width}
            step={step}
            ended={item !== undefined}
            lost={item?.tag === "lost"}
          />
          {peek && <i aria-hidden style={{ left: PAD + peek.index * step }} />}
        </button>
      ) : (
        <div className="wish-seq-track">
          <Marks
            pulls={pulls}
            top={top}
            start={start}
            end={end}
            width={width}
            step={step}
            ended={item !== undefined}
            lost={item?.tag === "lost"}
          />
        </div>
      )}
      {length > 0 && (
        <span id={help} className="sr-only">
          {t.keys}
        </span>
      )}
      {peek &&
        active &&
        createPortal(
          <div
            id={tip}
            role="tooltip"
            className={cn(BUBBLE_CLASS, "tabular")}
            // Below the lane, as the other tips sit below what they're on; above it near the window's foot.
            style={{
              left: Math.max(8, Math.min(peek.x - 12, window.innerWidth - 200)),
              top: peek.y + 104 > window.innerHeight ? peek.y - 88 : peek.y + 30,
            }}
          >
            <b className="font-semibold">{active.name}</b>
            <span className="text-muted">
              {t.position(peek.index + 1)} ·{" "}
              {active.rank ? text.wishes.full.star(active.rank) : t.unknown}
            </span>
            <span className="text-muted">{formatDateTime(active.time)}</span>
          </div>,
          document.body,
        )}
    </li>
  )
}

const Marks = memo(function Marks({
  pulls,
  top,
  start,
  end,
  width,
  step,
  ended,
  lost,
}: {
  pulls: readonly CardPull[]
  top: number
  start: number
  end: number
  width: number
  step: number
  /** The run ended in one of the top rank, the lane's last mark. */
  ended: boolean
  lost: boolean
}) {
  const gradient = useId()
  const length = end - start
  const endX = PAD + Math.max(0, length - 1) * step
  const paths = laneMarks(pulls, top, start, end, step)
  // The last stretch of the run fades into the item, fainter when it was lost.
  const tail = ended ? Math.min(endX - PAD, width * 0.08) : 0
  const color = top >= 5 ? "var(--gold-fg)" : "var(--purple-fg)"
  return (
    <svg
      width={width}
      height={LANE}
      viewBox={`0 0 ${width} ${LANE}`}
      aria-hidden="true"
      focusable="false"
    >
      <line className="wish-track-base" x1={PAD} y1={MID} x2={width - PAD} y2={MID} />
      {length > 1 && <line className="wish-track-run" x1={PAD} y1={MID} x2={endX} y2={MID} />}
      {tail > 0 && (
        <>
          <defs>
            <linearGradient id={gradient}>
              <stop offset="0" style={{ stopColor: color, stopOpacity: 0 }} />
              <stop offset="1" style={{ stopColor: color, stopOpacity: lost ? 0.3 : 0.55 }} />
            </linearGradient>
          </defs>
          <rect x={endX - tail} y={MID - 1} width={tail} height={2} fill={`url(#${gradient})`} />
        </>
      )}
      <path className="wish-mark-three" d={paths.dot} />
      <path className="wish-mark-tick3" d={paths.tick3} />
      <path className="wish-mark-four" d={paths.tick4} />
      <path className="wish-mark-unknown" d={paths.unknown} />
      <path className={cn("wish-mark-star4", lost && "is-lost")} d={paths.star4} />
      <path className={cn("wish-mark-five", lost && "is-lost")} d={paths.star5} />
    </svg>
  )
})
