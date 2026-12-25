// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea
// Modified from userscripts/src/85-follow-locate.js of genshin-sniffer at commit 37feb14.
  // [85-follow-locate] 定位、自动跟随、开关状态与地图事件处理
  function locatePlayer(map = officialMap) {
    if (!map || !live.playerPos) return false
    const [lat, lng] = worldToOfficial(live.playerPos.x, live.playerPos.z)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false
    const zoom = Math.max(map.getZoom(), -1)
    map.setView([lat, lng], zoom, { animate: true })
    return true
  }

  function tryAutoLocateAfterMapSwitch() {
    const pending = autoLocateAfterWebMapSwitch
    if (!pending || pending.webMapId !== activeWebMapId) return false
    const map = officialMap
    if (!map || map === pending.locatedMap) return false
    try {
      const container =
        typeof map.getContainer === 'function' ? map.getContainer() : null
      if (container && container.isConnected === false) return false
      if (!locatePlayer(map)) return false
    } catch {
      // 旧地图可能已被站点销毁；等待新实例 attachMap 后再定位。
      return false
    }
    pending.locatedMap = map
    return true
  }

  function handleOverlayMapEvent(event) {
    const eventType = event && event.type
    if (eventType === 'dragstart') {
      mapIsDragging = true
    } else if (eventType === 'dragend') {
      mapIsDragging = false
    } else if (eventType === 'zoomstart') {
      mapIsZooming = true
    } else if (eventType === 'zoomend') {
      mapIsZooming = false
    }
    if (eventType === 'resize') resizeCanvas(true)
    scheduleDraw()
  }

  function setFollowPlayer(enabled) {
    const next = Boolean(enabled)
    if (followPlayerEnabled === next) return
    followPlayerEnabled = next
    followPlayerAnchor = null
    updateHud()
    scheduleDraw()
  }

  function setRotateWithHeading(enabled) {
    const next = Boolean(enabled)
    if (rotateWithHeadingEnabled === next) return
    rotateWithHeadingEnabled = next
    saveConfig()
    updateHud()
    scheduleDraw()
  }

  function setAutoSwitchWebMap(enabled) {
    const next = Boolean(enabled)
    if (autoSwitchWebMapEnabled === next) return
    autoSwitchWebMapEnabled = next
    saveConfig()
    // 重新开启时立即根据当前游戏场景同步一次；关闭期间不记录新场景。
    if (next) syncWebMapWithGameScene()
    notifyUI()
  }

  function setHideWebMapUi(enabled) {
    const next = Boolean(enabled)
    if (hideWebMapUiEnabled === next) return
    hideWebMapUiEnabled = next
    saveConfig()
    syncWebMapUiHiding()
    notifyUI()
  }

  function followPlayerOnMap(map) {
    if (!followPlayerEnabled || mapIsDragging || mapIsZooming || !map) return
    if (
      !live.playerPos ||
      !Number.isFinite(live.playerPos.x) ||
      !Number.isFinite(live.playerPos.z)
    ) {
      // 传送时场景数据会先清空，随后才出现玩家；保留上一个锚点，
      // 等新位置到达后按完整位移平移地图，避免传送后跟随停住。
      return
    }
    const [lat, lng] = worldToOfficial(live.playerPos.x, live.playerPos.z)
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return
    }
    if (!followPlayerAnchor) {
      followPlayerAnchor = { lat, lng }
      return
    }
    if (
      Math.abs(followPlayerAnchor.lat - lat) < 1e-9 &&
      Math.abs(followPlayerAnchor.lng - lng) < 1e-9
    ) {
      return
    }
    if (
      typeof map.project !== 'function' ||
      typeof map.unproject !== 'function' ||
      typeof map.setView !== 'function' ||
      typeof map.getCenter !== 'function'
    ) {
      followPlayerAnchor = { lat, lng }
      return
    }
    const zoom = typeof map.getZoom === 'function' ? map.getZoom() : 0
    if (!Number.isFinite(zoom)) {
      followPlayerAnchor = { lat, lng }
      return
    }
    const center = map.getCenter()
    if (!center || !Number.isFinite(center.lat) || !Number.isFinite(center.lng)) {
      followPlayerAnchor = { lat, lng }
      return
    }
    const previousAnchor = followPlayerAnchor
    followPlayerAnchor = { lat, lng }
    try {
      const previousPoint = map.project(previousAnchor, zoom)
      const nextPoint = map.project(followPlayerAnchor, zoom)
      const centerPoint = map.project(center, zoom)
      if (
        !previousPoint ||
        !nextPoint ||
        !centerPoint ||
        !Number.isFinite(previousPoint.x) ||
        !Number.isFinite(previousPoint.y) ||
        !Number.isFinite(nextPoint.x) ||
        !Number.isFinite(nextPoint.y) ||
        !Number.isFinite(centerPoint.x) ||
        !Number.isFinite(centerPoint.y)
      ) {
        return
      }
      const nextCenter = map.unproject(
        {
          x: centerPoint.x + nextPoint.x - previousPoint.x,
          y: centerPoint.y + nextPoint.y - previousPoint.y,
        },
        zoom,
      )
      if (!nextCenter || !Number.isFinite(nextCenter.lat) || !Number.isFinite(nextCenter.lng)) {
        return
      }
      map.setView([nextCenter.lat, nextCenter.lng], zoom, { animate: false })
    } catch {
      // ignore
    }
  }
