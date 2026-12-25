// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { ChevronLeft, ChevronRight } from "lucide-react"
import {
  type KeyboardEvent,
  memo,
  type PointerEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { FilterChip } from "@/components/FilterChip"
import { text } from "@/i18n"
import { cn } from "@/lib/cn"
import { usePoolCardStore } from "@/stores/poolCardStore"
import { PoolCard } from "./PoolCard"
import type { CardKey, PoolCardModel } from "./poolCards"
import "./poolDeck.css"

const t = text.wishes

/** A card's width, the room the stacks at both ends take, the gap between cards in view. */
const CARD = 440
const PEEK = 28
const GAP = 16
/** How far each card in a stack sits out from the one before it, and how small it gets. */
const STEP = 30
const SCALES = [1, 0.95, 0.9]
const FAR_SCALE = 0.85
/** A drag moves the cards once the pointer has gone this far; past the other, it turns at least one. */
const DRAG_START = 6
const DRAG_TURN = 60

type Props = {
  cards: readonly PoolCardModel[]
  onFull: (key: CardKey) => void
  /** The buttons at the end of the pools' row. */
  tools: ReactNode
}

/**
 * The pools as a stack of cards: as many side by side as fit, the rest stacked
 * behind at both ends. A pool's chip, the arrows, the arrow keys, a click on a
 * card behind and a drag bring cards to the front.
 */
export function PoolDeck({ cards, onFull, tools }: Props) {
  const [width, setWidth] = useState(0)
  const [active, setActive] = useState(0)
  const [dragX, setDragX] = useState<number | null>(null)
  const drag = useRef<{ x: number; id: number; on: boolean } | null>(null)
  const dragged = useRef(false)
  const stage = useRef<HTMLElement>(null)

  // Measured before the first paint; the cards render only then, so they appear in place rather than move there.
  useLayoutEffect(() => {
    const element = stage.current
    if (!element) return
    setWidth(Math.round(element.getBoundingClientRect().width))
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.round(entry.contentRect.width))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const count = cards.length
  const room = width || CARD + 2 * (PEEK + STEP)
  const cardWidth = Math.min(CARD, room - 2 * (PEEK + STEP))
  const shown = Math.max(
    1,
    Math.min(count, Math.floor((room - 2 * PEEK + GAP) / (cardWidth + GAP))),
  )
  const last = Math.max(0, count - shown)
  const left = Math.round((room - (shown * cardWidth + (shown - 1) * GAP)) / 2)
  const at = Math.max(0, Math.min(last, active))
  const pitch = cardWidth + GAP

  const go = (index: number) => setActive(Math.max(0, Math.min(last, index)))
  const show = (index: number) => {
    if (index < at) go(index)
    else if (index > at + shown - 1) go(index - shown + 1)
  }

  // Where the cards are, in card steps; past either end a drag gives way less and less.
  let position = at - (dragX ?? 0) / pitch
  if (position < 0) position = -Math.min(0.35, -position * 0.3)
  else if (position > last) position = last + Math.min(0.35, (position - last) * 0.3)

  const place = (slot: number) => {
    const away = slot >= 0 && slot <= shown - 1 ? 0 : slot < 0 ? -slot : slot - shown + 1
    const scale = away > 2 ? FAR_SCALE : (SCALES[away] ?? FAR_SCALE)
    const shrink = ((1 - scale) / 2) * cardWidth
    const x =
      away === 0
        ? left + slot * pitch
        : slot < 0
          ? left - STEP * Math.min(away, 3) - shrink
          : left + (shown - 1) * pitch + STEP * Math.min(away, 3) + shrink
    return { x, scale, away }
  }

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0) return
    drag.current = { x: event.clientX, id: event.pointerId, on: false }
    dragged.current = false
  }
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const d = drag.current
    if (!d || d.id !== event.pointerId) return
    // Released outside before the drag captured the pointer: no pointerup came here.
    if (event.buttons === 0) {
      drag.current = null
      setDragX(null)
      return
    }
    const off = event.clientX - d.x
    if (!d.on) {
      if (Math.abs(off) < DRAG_START) return
      d.on = true
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    setDragX(off)
  }
  const onPointerUp = (event: PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d?.on) return
    dragged.current = true
    // The click that ends a drag is not a click on a card.
    setTimeout(() => {
      dragged.current = false
    }, 0)
    const off = event.type === "pointercancel" ? 0 : event.clientX - d.x
    let turn = Math.round(-off / pitch)
    if (turn === 0 && Math.abs(off) > DRAG_TURN) turn = off < 0 ? 1 : -1
    setDragX(null)
    go(at + turn)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.target !== event.currentTarget) return
    if (event.key === "ArrowLeft") {
      event.preventDefault()
      go(at - 1)
    } else if (event.key === "ArrowRight") {
      event.preventDefault()
      go(at + 1)
    }
  }

  let group = ""
  return (
    <div className="pool-deck flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div
          role="toolbar"
          aria-label={t.deck.label}
          className="mr-auto flex min-w-0 flex-wrap items-center gap-1.5"
        >
          {cards.map((card, index) => {
            const heading = card.group !== group
            group = card.group
            const inView = index >= at && index < at + shown
            return (
              <span key={card.key} className="contents">
                {heading && (
                  <span className={cn("mr-0.5 text-[12px] text-muted", index > 0 && "ml-2")}>
                    {card.group === "genshin" ? t.deck.genshin : t.ugc.heading}
                  </span>
                )}
                <FilterChip
                  pressed={inView}
                  onPress={() => show(index)}
                  selected="text-(--accent-text) before:border-accent before:bg-(--accent-soft)"
                >
                  {card.name}
                </FilterChip>
              </span>
            )
          })}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <span className="text-[12px] text-muted tabular">
            {t.deck.count(at + 1, at + shown, count)}
          </span>
          {tools}
        </div>
      </div>
      <section
        ref={stage}
        aria-roledescription={t.deck.carousel}
        aria-label={t.deck.label}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the arrow keys turn the cards
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={cn(
          "pool-deck__stage min-h-0 flex-1 select-none",
          dragX !== null && "is-dragging",
        )}
      >
        {/* One layer for both, which rises with the page: the arrows keep their own hover and press. */}
        <div className="pool-deck__arrows">
          {at > 0 && (
            <Arrow
              label={t.deck.prev}
              left={Math.max(4, left - 2 * STEP - 22 - 52)}
              onPress={() => go(at - 1)}
            >
              <ChevronLeft aria-hidden size={20} />
            </Arrow>
          )}
          {at < last && (
            <Arrow
              label={t.deck.next}
              left={Math.min(
                room - 44,
                left + shown * cardWidth + (shown - 1) * GAP + 2 * STEP + 34,
              )}
              onPress={() => go(at + 1)}
            >
              <ChevronRight aria-hidden size={20} />
            </Arrow>
          )}
        </div>
        {width > 0 &&
          cards.map((card, index) => {
            // Between two places as a drag or a turn goes, so the cards move, shrink and dim smoothly.
            const slot = index - position
            const from = Math.floor(slot)
            const share = slot - from
            const a = place(from)
            const b = place(from + 1)
            const x = a.x + (b.x - a.x) * share
            const scale = a.scale + (b.scale - a.scale) * share
            const away = a.away + (b.away - a.away) * share
            const front = Math.round(away) === 0
            const dim = away <= 1 ? away * 0.5 : Math.min(0.7, 0.5 + (away - 1) * 0.2)
            return (
              <div
                key={card.key}
                aria-hidden={!front}
                onClick={() => {
                  if (!dragged.current && !front) show(index)
                }}
                className={cn("pool-deck__slot", front ? "is-front" : "is-side")}
                style={{
                  width: cardWidth,
                  transform: `translateX(${Math.round(x)}px) scale(${scale.toFixed(4)})`,
                  zIndex: 100 - Math.round(away * 20),
                  visibility: away >= 2.999 ? "hidden" : "visible",
                  opacity: away <= 2 ? 1 : Math.max(0, 3 - away),
                  ["--dim" as string]: dim.toFixed(3),
                }}
              >
                <div inert={!front} className="h-full">
                  <DeckCard card={card} onFull={onFull} />
                </div>
              </div>
            )
          })}
      </section>
    </div>
  )
}

function Arrow({
  label,
  left,
  onPress,
  children,
}: {
  label: string
  left: number
  onPress: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onPress}
      onPointerDown={event => event.stopPropagation()}
      className="pool-deck__arrow"
      style={{ left }}
    >
      {children}
    </button>
  )
}

/** A card with its remembered view, kept as it is while the deck moves around it. */
const DeckCard = memo(function DeckCard({
  card,
  onFull,
}: {
  card: PoolCardModel
  onFull: (key: CardKey) => void
}) {
  const view = usePoolCardStore(s => s.views[card.key] ?? "list")
  const stat = usePoolCardStore(s => s.stats[card.key] ?? "stats")
  return (
    <PoolCard
      card={card}
      view={view}
      stat={stat}
      onView={value => usePoolCardStore.getState().setView(card.key, value)}
      onStat={value => usePoolCardStore.getState().setStat(card.key, value)}
      onFull={card.group === "genshin" ? () => onFull(card.key) : undefined}
    />
  )
})
