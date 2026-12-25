// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import {
  createElement,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import { createPortal } from "react-dom"
import { cn } from "@/lib/cn"
import { motionAllowed } from "@/lib/motion"

const OPEN_DELAY_MS = 400
/** A bubble's way out (controls.css). */
const LEAVE_MS = 450
/** After a tip starts to close, the next one opens at once for this long. */
const WARM_MS = 300
/** Between the trigger and the bubble, and between the bubble and the window's edges. */
const GAP = 8
const MARGIN = 8
/** From the pointer down to a bubble under it, clear of the arrow cursor. */
const CURSOR = 20
/** A tip's bubble, for a tip drawn apart from this one's trigger and timing. */
export const BUBBLE_CLASS =
  "mg-tip pointer-events-none fixed z-[calc(var(--z-index-overlay)+1)] flex flex-col rounded-[12px] border border-border bg-overlay px-3 py-2 text-[12px] text-foreground leading-[1.6] shadow-(--pop-shadow)"
/** A plain text tip's bubble. */
const TEXT_BUBBLE = "max-w-[300px] gap-1 whitespace-pre-line"

/** Tips open now, and when one last started to close: the next opens at once while one is warm. */
const tips = { open: 0, closedAt: Number.NEGATIVE_INFINITY }
const warm = () => tips.open > 0 || Date.now() - tips.closedAt < WARM_MS
/** Where the pointer last was over a tip's element, in window coordinates. */
const pointer = { x: 0, y: 0 }
const track = (event: { clientX: number; clientY: number }) => {
  pointer.x = event.clientX
  pointer.y = event.clientY
}

/** Whether an element's text is cut short; one pixel of height is let go, as sizes are rounded. */
function isCut(element: HTMLElement | null) {
  if (!element) return false
  const { scrollWidth, clientWidth, scrollHeight, clientHeight } = element
  return scrollWidth > clientWidth || scrollHeight > clientHeight + 1
}

/**
 * A bubble shown after the pointer rests on an element, or when it gets
 * keyboard focus, in place of the browser's own title box. Spread `props` on
 * the element and render `bubble` inside it. Not HeroUI's Tooltip: its
 * trigger takes focus, which it must not inside cards that are buttons. Pages
 * draw thousands of these, so a closed one is only handlers; the bubble mounts
 * when open, in a portal so scrolling lists do not clip it.
 *
 * Only the outermost tip under the pointer opens, so a block with a tip shows
 * that one tip all over, even on an icon that has its own. Keyboard focus
 * opens it at once, and so does the pointer while another tip is open or has
 * just closed. Opened by the pointer, the bubble sits by the pointer and
 * follows it over the element; opened by focus, it sits by the element.
 *
 * `whenCut` opens it only while the element cuts its text short.
 */
export function useTip<E extends HTMLElement = HTMLElement>(
  content: ReactNode,
  bubbleClassName = TEXT_BUBBLE,
  whenCut = false,
) {
  const [phase, setPhase] = useState<"closed" | "open" | "leaving">("closed")
  const anchor = useRef<E>(null)
  // Waiting to open, and the way out before it unmounts: apart, so closing twice keeps the second.
  const opening = useRef<number | undefined>(undefined)
  const leaving = useRef<number | undefined>(undefined)
  const shown = useRef(false)
  // State, not a ref: a source change while open must re-render the bubble.
  const [byPointer, setByPointer] = useState(true)
  // <Activity> runs this on hiding a page and again on showing it, keeping state and refs.
  useEffect(() => {
    setPhase("closed")
    return () => {
      clearTimeout(opening.current)
      clearTimeout(leaving.current)
      if (shown.current) tips.open--
      shown.current = false
    }
  }, [])
  if (content === undefined || content === null || content === false || content === "") {
    // Content gone while open: no bubble, and it counts as closed.
    if (phase !== "closed") {
      clearTimeout(opening.current)
      clearTimeout(leaving.current)
      if (shown.current) tips.open--
      shown.current = false
      setPhase("closed")
    }
    return { props: {}, bubble: null }
  }
  const open = () => {
    clearTimeout(opening.current)
    clearTimeout(leaving.current)
    if (!shown.current) tips.open++
    shown.current = true
    setPhase("open")
  }
  const show = (now: boolean) => {
    if (anchor.current?.parentElement?.closest("[data-tip]")) return
    if (whenCut && !isCut(anchor.current)) return
    clearTimeout(opening.current)
    if (now || phase === "leaving" || warm()) open()
    else opening.current = window.setTimeout(open, OPEN_DELAY_MS)
  }
  const hide = () => {
    clearTimeout(opening.current)
    if (!shown.current) return
    shown.current = false
    tips.open--
    tips.closedAt = Date.now()
    if (!motionAllowed()) return setPhase("closed")
    setPhase("leaving")
    leaving.current = window.setTimeout(() => setPhase("closed"), LEAVE_MS)
  }
  const props = {
    ref: anchor,
    "data-tip": "",
    onPointerEnter: (event: React.PointerEvent) => {
      if (event.pointerType === "touch") return
      setByPointer(true)
      track(event)
      show(false)
    },
    onPointerMove: track,
    onPointerLeave: hide,
    onPointerDown: hide,
    onFocus: (event: React.FocusEvent) => {
      if (!event.target.matches(":focus-visible")) return
      setByPointer(false)
      show(true)
    },
    onBlur: hide,
  }
  const bubble =
    phase === "closed" ? null : (
      <Bubble
        anchor={anchor}
        className={bubbleClassName}
        follow={byPointer}
        leaving={phase === "leaving"}
        onClose={hide}
      >
        {content}
      </Bubble>
    )
  return { props, bubble }
}

type TipProps = Omit<HTMLAttributes<HTMLElement>, "content"> & {
  /** What the bubble says; none shows no bubble. Text keeps its line breaks. */
  content: ReactNode
  /**
   * The element the tip is on; a span unless the layout needs another. Give
   * it the `contents` class to wrap a control without a box of its own.
   */
  as?: "span" | "div" | "li" | "p" | "h2"
  /** The bubble's width and padding, for content other than plain text. */
  bubbleClassName?: string
  /** For a name that may be cut short: opens only while it is. */
  whenCut?: boolean
}

/** An element with a tip: see useTip. */
export function Tip({
  content,
  as = "span",
  bubbleClassName,
  whenCut,
  children,
  ...rest
}: TipProps) {
  const tip = useTip(content, bubbleClassName, whenCut)
  return createElement(as, { ...rest, ...tip.props }, children, tip.bubble)
}

type BubbleProps = {
  anchor: RefObject<HTMLElement | null>
  className: string
  /** By the pointer, following it; else by the anchor. */
  follow: boolean
  /** Closing: it shrinks and fades out, then goes. */
  leaving: boolean
  onClose: () => void
  children: ReactNode
}

function Bubble({ anchor, className, follow, leaving, onClose, children }: BubbleProps) {
  const box = useRef<HTMLDivElement>(null)
  // Below the pointer or the trigger, or above it when only that fits, or as low as the window
  // lets it when neither does, over it; placed before paint.
  const place = useCallback(() => {
    const element = box.current
    if (!element) return
    let at: { left: number; top: number; bottom: number } | undefined
    if (follow) {
      at = { left: pointer.x, top: pointer.y, bottom: pointer.y + CURSOR - GAP }
    } else {
      // A `contents` wrapper has no box of its own; its first child stands for it.
      const node = anchor.current
      const target =
        node && getComputedStyle(node).display === "contents" ? node.firstElementChild : node
      const rect = target?.getBoundingClientRect()
      if (rect) at = { left: rect.left - 4, top: rect.top, bottom: rect.bottom }
    }
    if (!at) return
    const below = at.bottom + GAP
    const above = at.top - GAP - element.offsetHeight
    const lowest = Math.max(MARGIN, innerHeight - MARGIN - element.offsetHeight)
    const fitsBelow = below <= lowest
    const top = fitsBelow ? below : above >= MARGIN ? above : lowest
    const left = Math.max(MARGIN, Math.min(at.left, innerWidth - element.offsetWidth - MARGIN))
    element.style.top = `${top}px`
    element.style.left = `${left}px`
    // It grows from where it points: the pointer, or the trigger's corner.
    const x = follow ? `${at.left - left}px` : "left"
    element.style.transformOrigin = `${x} ${!fitsBelow && above >= MARGIN ? "bottom" : "top"}`
  }, [anchor, follow])
  useLayoutEffect(place, [place])
  // Moved without opening again, once a frame; still on the way out.
  useEffect(() => {
    if (!follow || leaving) return
    let frame = 0
    const move = (event: PointerEvent) => {
      track(event)
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0
          place()
        })
      }
    }
    addEventListener("pointermove", move, { passive: true })
    return () => {
      removeEventListener("pointermove", move)
      cancelAnimationFrame(frame)
    }
  }, [follow, leaving, place])
  // The bubble stays where it was placed, so it goes when anything scrolls.
  useEffect(() => {
    addEventListener("scroll", onClose, { capture: true, passive: true })
    return () => removeEventListener("scroll", onClose, { capture: true })
  }, [onClose])

  return createPortal(
    <div ref={box} role="tooltip" className={cn(BUBBLE_CLASS, leaving && "is-leaving", className)}>
      {children}
    </div>,
    document.body,
  )
}
