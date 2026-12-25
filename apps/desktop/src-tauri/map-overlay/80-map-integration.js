// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea
// Modified from userscripts/src/80-map-integration.js of genshin-sniffer at commit 37feb14.
  // [80-map-integration] Leaflet 实例接管、旋转配合与瓦片/鼠标事件适配
  function attachMap(map) {
    if (!map || map === officialMap || typeof map.latLngToContainerPoint !== 'function') return
    const routeWebMapId = readWebMapIdFromLocation()
    if (routeWebMapId && routeWebMapId !== activeWebMapId) switchActiveWebMap(routeWebMapId)
    if (officialMap) detachOverlay()
    officialMap = map

    const container = typeof map.getContainer === 'function' ? map.getContainer() : null
    if (!container) {
      officialMap = null
      return
    }
    try {
      if (getComputedStyle(container).position === 'static') container.style.position = 'relative'
    } catch {
      // ignore
    }

    let rotationLayer = null
    let rotationMapPane = null
    try {
      const mapPane =
        typeof map.getPane === 'function' ? map.getPane('mapPane') : null
      const pane = mapPane || container.querySelector('.leaflet-map-pane')
      if (pane && pane.parentNode) {
        const layer = document.createElement('div')
        layer.className = 'gi-live-map-rotator'
        // Keep the wrapper itself unsized so Leaflet's getSizedParentNode skips
        // it and measures the untransformed container. A rotated wrapper's
        // bounding box would otherwise distort Leaflet's drag distance scale.
        layer.style.cssText =
          'position:absolute;left:0;top:0;width:0;height:0;overflow:visible;pointer-events:auto;will-change:transform;'
        pane.parentNode.insertBefore(layer, pane)
        layer.appendChild(pane)
        rotationLayer = layer
        rotationMapPane = pane
      }
    } catch {
      // Rendering still works without heading rotation if Leaflet's DOM is unusual.
    }

    const root = document.createElement('div')
    root.className = 'gi-live-overlay'
    root.style.cssText =
      'position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none;z-index:650;'
    const canvas = document.createElement('canvas')
    canvas.style.cssText =
      'position:absolute;left:0;top:0;width:100%;height:100%;display:block;pointer-events:none;'
    root.appendChild(canvas)
    container.appendChild(root)

    ensureOverlayStyle()
    const uiRoot = document.createElement('div')
    uiRoot.className = 'gi-live-ui'
    uiRoot.style.cssText =
      'position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;'
    container.appendChild(uiRoot)

    let pressStart = null
    const isUiTarget = (target) => {
      if (!target || typeof target.closest !== 'function') return false
      return !!target.closest(
        '.gi-live-popup, .gi-live-hud, .gi-live-calibration, .gi-live-api-settings, .gi-live-filters, .leaflet-control, .leaflet-popup, a, button, input, select, textarea',
      )
    }
    const pointerDownHandler = (event) => {
      if (event.button !== 0) {
        pressStart = null
        return
      }
      if (isUiTarget(event.target)) {
        pressStart = null
        return
      }
      closeFilterPopover()
      closeFollowPopover()
      pressStart = { x: event.clientX, y: event.clientY }
    }
    const clickHandler = (event) => {
      if (event.button !== 0) return
      if (isUiTarget(event.target)) return
      const start = pressStart
      pressStart = null
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) return
      if (!overlay) return
      if (calibration.open && calibration.pickEntityIndex !== null) {
        const rect = container.getBoundingClientRect()
        const target = hitTest(event.clientX - rect.left, event.clientY - rect.top)
        const targetPoint = calibration.points[calibration.pickEntityIndex]
        let pos = null
        let label = ''
        if (target && targetPoint) {
          if (target.type === 'player' && live.playerPos) {
            pos = live.playerPos
            label = '玩家'
          } else if (target.type === 'entity') {
            const targetEntity = live.entities.get(target.id)
            if (targetEntity && targetEntity.pos) {
              pos = targetEntity.pos
              label =
                resolveEntityName(targetEntity) ||
                targetEntity.name ||
                `实体 ${targetEntity.id}`
            }
          }
        }
        if (pos && targetPoint) {
          event.preventDefault()
          event.stopPropagation()
          targetPoint.x = formatCalibrationNumber(pos.x)
          targetPoint.z = formatCalibrationNumber(pos.z)
          targetPoint.entityLabel = label
          calibration.pickEntityIndex = null
          calibration.error = ''
          calibration.message = ''
          saveConfig()
          updateCalibrationCursor()
          renderCalibrationPanel()
          scheduleDraw()
          return
        }
        calibration.error = '请点击地图上的实体标记（或玩家箭头）'
        updateCalibrationStatus()
        return
      }
      if (calibration.open && calibration.pickIndex !== null) {
        const rect = container.getBoundingClientRect()
        const localPoint = unrotateOverlayPoint({
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        })
        const point = map.containerPointToLatLng([
          localPoint.x,
          localPoint.y,
        ])
        const targetPoint = calibration.points[calibration.pickIndex]
        if (
          point &&
          targetPoint &&
          Number.isFinite(point.lat) &&
          Number.isFinite(point.lng)
        ) {
          event.preventDefault()
          event.stopPropagation()
          targetPoint.lat = point.lat
          targetPoint.lng = point.lng
          calibration.pickIndex = null
          calibration.error = ''
          calibration.message = ''
          saveConfig()
          updateCalibrationCursor()
          renderCalibrationPanel()
          scheduleDraw()
          return
        }
      }
      const rect = container.getBoundingClientRect()
      const target = hitTest(event.clientX - rect.left, event.clientY - rect.top)
      if (target) {
        event.preventDefault()
        event.stopPropagation()
        selectTarget(target)
      } else if (overlay.selection) {
        clearSelection()
      }
    }
    container.addEventListener('pointerdown', pointerDownHandler, true)
    container.addEventListener('click', clickHandler, true)

    const onMove = handleOverlayMapEvent
    map.on(MAP_OVERLAY_EVENTS, onMove)
    pageWindow.addEventListener('resize', onMove)

    let resizeObserver = null
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(() => {
        resizeCanvas(true)
        scheduleDraw()
      })
      resizeObserver.observe(container)
    }

    overlay = {
      map,
      container,
      root,
      canvas,
      ctx: canvas.getContext('2d'),
      uiRoot,
      hitTargets: [],
      hitTargetCount: 0,
      selection: null,
      popupData: null,
      popupPoint: null,
      popupSignature: '',
      popupCopyText: '',
      popupDirty: true,
      pointerDownHandler,
      clickHandler,
      onMove,
      resizeObserver,
      rotationLayer,
      rotationMapPane,
      rotationInputActive: false,
      rotationOrigin: null,
      rotationAngle: 0,
      rotationTilePadding: null,
      rotationTileCoverageApplied: '',
      tileCoverageAdapters: [],
      tileLayerAddHandler: null,
      mouseEventAdapter: null,
      width: 0,
      height: 0,
      dpr: 1,
    }
    installOverlayTileCoverage(map)
    installOverlayMouseEventAdapter(map)
    render(html`<${OverlayUI} />`, uiRoot)
    resizeCanvas()
    updateHud()
    renderCalibrationPanel()
    scheduleDraw()
    tryAutoLocateAfterMapSwitch()
  }

  function setConnection(text, state) {
    connectionText = text
    connectionState = state
    updateHud()
  }

  function updateHud() {
    notifyUI()
  }

  function resizeCanvas(forceMeasure = false) {
    if (!overlay) return
    // ResizeObserver 可用时尺寸变化会主动通知；每帧绘制不再重复读取布局。
    if (!forceMeasure && overlay.resizeObserver && overlay.width > 0 && overlay.height > 0) {
      return
    }
    const rect = overlay.container.getBoundingClientRect()
    const width = Math.max(1, Math.round(rect.width))
    const height = Math.max(1, Math.round(rect.height))
    const dpr = Math.min(pageWindow.devicePixelRatio || window.devicePixelRatio || 1, 3)
    if (overlay.width === width && overlay.height === height && overlay.dpr === dpr) return
    overlay.width = width
    overlay.height = height
    overlay.dpr = dpr
    overlay.canvas.width = Math.round(width * dpr)
    overlay.canvas.height = Math.round(height * dpr)
  }

  function normalizeOverlayAngle(angle) {
    let next = angle % (Math.PI * 2)
    if (next > Math.PI) next -= Math.PI * 2
    if (next <= -Math.PI) next += Math.PI * 2
    return next === 0 ? 0 : next
  }

  function rotateOverlayPoint(point) {
    if (!point) return null
    if (
      !overlay ||
      !overlay.rotationInputActive ||
      !overlay.rotationOrigin ||
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y)
    ) {
      return { x: point.x, y: point.y }
    }
    const angle = overlay.rotationAngle || 0
    if (!angle) return { x: point.x, y: point.y }
    const origin = overlay.rotationOrigin
    const dx = point.x - origin.x
    const dy = point.y - origin.y
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    return {
      x: origin.x + dx * cos - dy * sin,
      y: origin.y + dx * sin + dy * cos,
    }
  }

  function unrotateOverlayPoint(point) {
    if (!point) return null
    if (!overlay || !overlay.rotationInputActive || !overlay.rotationOrigin) {
      return { x: point.x, y: point.y }
    }
    const angle = overlay.rotationAngle || 0
    if (!angle) return { x: point.x, y: point.y }
    const origin = overlay.rotationOrigin
    const dx = point.x - origin.x
    const dy = point.y - origin.y
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    return {
      x: origin.x + dx * cos + dy * sin,
      y: origin.y - dx * sin + dy * cos,
    }
  }

  // Rotate the unrotated Leaflet pane around the player's current container point.
  // Because the origin moves with the player's container point, native Leaflet
  // dragging/panning still moves the rotated content in the pointer's direction.
  function updateOverlayRotation(map) {
    if (!overlay || overlay.map !== map) return
    let pivot = null
    if (
      rotateWithHeadingEnabled &&
      followPlayerEnabled &&
      live.playerPos &&
      Number.isFinite(live.playerPos.x) &&
      Number.isFinite(live.playerPos.z)
    ) {
      const [lat, lng] = worldToOfficial(live.playerPos.x, live.playerPos.z)
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        try {
          const point = map.latLngToContainerPoint([lat, lng])
          if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
            pivot = { x: point.x, y: point.y }
          }
        } catch {
          pivot = null
        }
      }
    }
    const active = Boolean(pivot && overlay.rotationLayer)
    let angle = 0
    if (active && live.playerYaw !== null && Number.isFinite(live.playerYaw)) {
      angle = normalizeOverlayAngle(-yawToCanvasAngle(live.playerYaw))
    }
    overlay.rotationInputActive = active
    overlay.rotationOrigin = active ? pivot : null
    overlay.rotationAngle = active ? angle : 0
    overlay.rotationTilePadding = active
      ? rotationTileCoveragePadding(overlay.width, overlay.height, pivot)
      : null
    const layer = overlay.rotationLayer
    if (layer) {
      if (active) {
        layer.style.transformOrigin = `${pivot.x}px ${pivot.y}px`
        layer.style.transform = `rotate(${angle}rad)`
      } else if (layer.style.transform || layer.style.transformOrigin) {
        layer.style.transformOrigin = ''
        layer.style.transform = ''
      }
    }
    refreshOverlayTileCoverage(map)
    try {
      overlay.container.classList.toggle('gi-live-map-rotating', active)
    } catch {
      // ignore
    }
  }

  // Leaflet only requests tiles for its axis-aligned, unrotated viewport. The
  // rotated map needs the tiles that can enter that viewport at any heading,
  // otherwise the corners show empty squares until the user pans the map.
  // Ask every GridLayer for the circle swept by the viewport around the player.
  function rotationTileCoveragePadding(width, height, pivot) {
    if (!pivot) return null
    const radius =
      Math.max(
        Math.hypot(pivot.x, pivot.y),
        Math.hypot(width - pivot.x, pivot.y),
        Math.hypot(width - pivot.x, height - pivot.y),
        Math.hypot(pivot.x, height - pivot.y),
      ) + 2
    if (!Number.isFinite(radius)) return null
    return {
      left: Math.max(0, radius - pivot.x),
      top: Math.max(0, radius - pivot.y),
      right: Math.max(0, pivot.x + radius - width),
      bottom: Math.max(0, pivot.y + radius - height),
    }
  }

  function patchOverlayTileCoverageLayer(layer) {
    if (!layer || !overlay || typeof layer._getTiledPixelBounds !== 'function') return false
    if (layer.__giLiveMapTileCoverage) return false
    const map = overlay.map
    const original = layer._getTiledPixelBounds
    const patched = function (center) {
      const bounds = original.call(this, center)
      const padding = overlay && overlay.map === map ? overlay.rotationTilePadding : null
      if (!padding || !bounds || !bounds.min || !bounds.max) return bounds
      const mapZoom = map._animatingZoom
        ? Math.max(map._animateToZoom, map.getZoom())
        : map.getZoom()
      let scale = 1
      try {
        if (typeof map.getZoomScale === 'function') {
          scale = map.getZoomScale(mapZoom, this._tileZoom)
        }
      } catch {
        return bounds
      }
      if (!Number.isFinite(scale) || scale <= 0) return bounds
      bounds.min.x -= padding.left * scale
      bounds.min.y -= padding.top * scale
      bounds.max.x += padding.right * scale
      bounds.max.y += padding.bottom * scale
      return bounds
    }
    try {
      layer._getTiledPixelBounds = patched
      layer.__giLiveMapTileCoverage = patched
    } catch {
      return false
    }
    overlay.tileCoverageAdapters.push({ layer, original, patched })
    return true
  }

  function installOverlayTileCoverage(map) {
    if (!overlay || overlay.map !== map) return
    const onLayerAdd = (event) => {
      if (!overlay || overlay.map !== map) return
      const layer = event && event.layer
      if (!patchOverlayTileCoverageLayer(layer)) return
      try {
        if (
          overlay.rotationInputActive &&
          !mapIsDragging &&
          !mapIsZooming &&
          !map._animatingZoom &&
          typeof layer._update === 'function'
        ) {
          layer._update()
        }
      } catch {
        // A custom grid layer may not support Leaflet's private update method.
      }
    }
    try {
      map.on('layeradd', onLayerAdd)
      overlay.tileLayerAddHandler = onLayerAdd
    } catch {
      // ignore
    }
    try {
      if (typeof map.eachLayer === 'function') {
        map.eachLayer((layer) => patchOverlayTileCoverageLayer(layer))
      }
    } catch {
      // ignore
    }
  }

  function refreshOverlayTileCoverage(map) {
    if (!overlay || overlay.map !== map) return
    const padding = overlay.rotationTilePadding
    const signature = padding
      ? [
          Math.ceil(padding.left),
          Math.ceil(padding.right),
          Math.ceil(padding.top),
          Math.ceil(padding.bottom),
        ].join(',')
      : ''
    if (signature === overlay.rotationTileCoverageApplied) return
    if (mapIsDragging || mapIsZooming || map._animatingZoom) return
    overlay.rotationTileCoverageApplied = signature
    for (const adapter of overlay.tileCoverageAdapters || []) {
      try {
        if (
          adapter.layer &&
          adapter.layer._map === map &&
          typeof adapter.layer._update === 'function'
        ) {
          adapter.layer._update()
        }
      } catch {
        // ignore
      }
    }
  }

  function restoreOverlayTileCoverage(map) {
    if (!overlay) return
    overlay.rotationTilePadding = null
    try {
      if (overlay.tileLayerAddHandler) map.off('layeradd', overlay.tileLayerAddHandler)
    } catch {
      // ignore
    }
    overlay.tileLayerAddHandler = null
    for (const adapter of overlay.tileCoverageAdapters || []) {
      try {
        if (adapter.layer._getTiledPixelBounds === adapter.patched) {
          adapter.layer._getTiledPixelBounds = adapter.original
        }
        if (adapter.layer.__giLiveMapTileCoverage === adapter.patched) {
          delete adapter.layer.__giLiveMapTileCoverage
        }
      } catch {
        // ignore
      }
    }
    overlay.tileCoverageAdapters = []
    overlay.rotationTileCoverageApplied = ''
  }

  // Leaflet converts pointer events to container points for clicks, popups and
  // wheel zoom. Keep its Point instance but feed it the unrotated coordinate.
  function installOverlayMouseEventAdapter(map) {
    if (!overlay) return
    const original = map.mouseEventToContainerPoint
    if (typeof original !== 'function') return
    const hadOwn = Object.prototype.hasOwnProperty.call(map, 'mouseEventToContainerPoint')
    const patched = function (event) {
      const point = original.call(this, event)
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return point
      if (!overlay || overlay.map !== map || !overlay.rotationInputActive) return point
      const draggable = this.dragging && this.dragging._draggable
      if (mapIsDragging || (draggable && (draggable._moving || draggable._moved))) return point
      const local = unrotateOverlayPoint(point)
      point.x = local.x
      point.y = local.y
      return point
    }
    try {
      map.mouseEventToContainerPoint = patched
      overlay.mouseEventAdapter = { hadOwn, original, patched }
    } catch {
      // ignore
    }
  }

  function restoreOverlayMouseEventAdapter() {
    if (!overlay || !overlay.mouseEventAdapter) return
    const map = overlay.map
    const adapter = overlay.mouseEventAdapter
    overlay.mouseEventAdapter = null
    try {
      if (map.mouseEventToContainerPoint !== adapter.patched) return
      if (adapter.hadOwn) map.mouseEventToContainerPoint = adapter.original
      else delete map.mouseEventToContainerPoint
    } catch {
      // ignore
    }
  }
