// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea
// Modified from userscripts/src/70-overlay-chrome.js of genshin-sniffer at commit 37feb14.
  // [70-overlay-chrome] 浮层挂载/卸载、样式和网页地图组件隐藏
  function detachOverlay() {
    if (!overlay) return
    mapIsDragging = false
    mapIsZooming = false
    followPlayerAnchor = null
    restoreOverlayTileCoverage(overlay.map)
    try {
      overlay.container.classList.remove('gi-live-map-rotating')
    } catch {
      // ignore
    }
    restoreOverlayMouseEventAdapter()
    overlay.rotationInputActive = false
    const rotationLayer = overlay.rotationLayer
    const mapPane = overlay.rotationMapPane
    if (rotationLayer) {
      rotationLayer.style.transform = ''
      rotationLayer.style.transformOrigin = ''
    }
    try {
      if (
        rotationLayer &&
        mapPane &&
        mapPane.parentNode === rotationLayer &&
        rotationLayer.parentNode
      ) {
        rotationLayer.parentNode.insertBefore(mapPane, rotationLayer)
      }
      if (rotationLayer && rotationLayer.parentNode) rotationLayer.remove()
    } catch {
      // ignore
    }
    try {
      overlay.map.off(MAP_OVERLAY_EVENTS, overlay.onMove)
    } catch {
      // ignore
    }
    try {
      pageWindow.removeEventListener('resize', overlay.onMove)
    } catch {
      // ignore
    }
    try {
      overlay.resizeObserver?.disconnect()
    } catch {
      // ignore
    }
    try {
      if (overlay.pointerDownHandler) {
        overlay.container.removeEventListener('pointerdown', overlay.pointerDownHandler, true)
      }
      if (overlay.clickHandler) {
        overlay.container.removeEventListener('click', overlay.clickHandler, true)
      }
    } catch {
      // ignore
    }
    try {
      if (overlay.uiRoot) {
        render(null, overlay.uiRoot)
        overlay.uiRoot.remove()
      }
      overlay.root.remove()
    } catch {
      // ignore
    }
    filterPopoverOpen = false
    followPopoverOpen = false
    activeSubKind = null
    try {
      overlay.container.style.cursor = ''
    } catch {
      // ignore
    }
    overlay = null
  }

  // 样式正文位于独立的 overlay.css，构建时内联到模板字符串中。
  const OVERLAY_CSS = `
__INLINE_OVERLAY_CSS__
`

  function ensureOverlayStyle() {
    if (document.getElementById('gi-live-overlay-style')) return
    const style = document.createElement('style')
    style.id = 'gi-live-overlay-style'
    style.textContent = OVERLAY_CSS
    ;(document.head || document.documentElement).appendChild(style)
  }

  function syncWebMapUiHiding() {
    try {
      if (!document.documentElement) return false
      let style = document.getElementById(WEB_MAP_UI_HIDE_STYLE_ID)
      if (!style) {
        style = document.createElement('style')
        style.id = WEB_MAP_UI_HIDE_STYLE_ID
        ;(document.head || document.documentElement).appendChild(style)
      }
      if (style.textContent !== WEB_MAP_UI_HIDE_CSS) style.textContent = WEB_MAP_UI_HIDE_CSS
      document.documentElement.classList.remove(WEB_MAP_UI_HIDE_LEGACY_ROOT_CLASS)
      const hiddenSiblings = document.querySelectorAll(`.${WEB_MAP_UI_HIDE_SIBLING_CLASS}`)
      if (!hideWebMapUiEnabled) {
        for (const element of hiddenSiblings) element.classList.remove(WEB_MAP_UI_HIDE_SIBLING_CLASS)
        return true
      }
      const anchor = document.querySelector(WEB_MAP_UI_HIDE_ANCHOR_SELECTOR)
      const parent = anchor?.parentElement
      if (!parent) {
        for (const element of hiddenSiblings) element.classList.remove(WEB_MAP_UI_HIDE_SIBLING_CLASS)
        return false
      }
      for (const element of hiddenSiblings) {
        if (element.parentElement !== parent || element === anchor) {
          element.classList.remove(WEB_MAP_UI_HIDE_SIBLING_CLASS)
        }
      }
      for (const element of parent.children) {
        if (element !== anchor) element.classList.add(WEB_MAP_UI_HIDE_SIBLING_CLASS)
      }
      return true
    } catch {
      return false
    }
  }
