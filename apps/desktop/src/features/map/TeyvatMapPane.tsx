// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

import { toast } from "@heroui/react"
import { useEffect, useRef } from "react"
import { text } from "@/i18n"
import {
  closeTeyvatMap,
  type MapBounds,
  type MapSite,
  openTeyvatMap,
  resizeTeyvatMap,
  setTeyvatMapVisible,
  toBackendError,
} from "@/lib/backend"
import { useCaptureStore } from "@/stores/captureStore"

type Props = {
  site: MapSite
  onClose: () => void
}

// The map is one native webview. Its calls take turns, so a resize or close
// requested during startup runs after the webview exists.
let queue: Promise<void> = Promise.resolve()

function enqueue(task: () => Promise<void>): Promise<void> {
  const next = queue.then(task, task)
  queue = next.then(
    () => undefined,
    () => undefined, // A failed call must not stop the calls requested after it.
  )
  return next
}

function boundsOf(element: HTMLElement): MapBounds {
  const { x, y, width, height } = element.getBoundingClientRect()
  return { x, y, width, height }
}

function reportError(error: unknown) {
  toast(text.nav.mapFailed, {
    description: toBackendError(error).message,
    variant: "danger",
    timeout: 0,
  })
}

/**
 * The official Teyvat Interactive Map fills the main area. Its placeholder
 * follows the pane, including resizes the native view does not see.
 */
export function TeyvatMapPane({ site, onClose }: Props) {
  const holder = useRef<HTMLDivElement>(null)
  const panelOpen = useCaptureStore(s => s.panelOpen)

  useEffect(() => {
    const element = holder.current
    if (!element) return
    let disposed = false
    let frame = 0

    void enqueue(() => openTeyvatMap(site, boundsOf(element))).then(
      () => undefined,
      (error: unknown) => {
        if (disposed) return
        reportError(error)
        onClose()
      },
    )

    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        if (disposed) return
        void enqueue(() => resizeTeyvatMap(boundsOf(element))).catch((error: unknown) => {
          if (disposed) return
          reportError(error)
          onClose()
        })
      })
    })
    observer.observe(element)

    return () => {
      disposed = true
      observer.disconnect()
      cancelAnimationFrame(frame)
      void enqueue(closeTeyvatMap).catch(reportError)
    }
  }, [site, onClose])

  useEffect(() => {
    void enqueue(() => setTeyvatMapVisible(!panelOpen)).catch(reportError)
  }, [panelOpen])

  return (
    // The native webview paints above the app's own layers, so hide it while
    // the sidebar's account panel is open.
    <div ref={holder} className="absolute inset-0 bg-surface" />
  )
}
