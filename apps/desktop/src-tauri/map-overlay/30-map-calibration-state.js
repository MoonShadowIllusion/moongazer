// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea
// Modified from userscripts/src/30-map-calibration-state.js of genshin-sniffer at commit 37feb14.
  // [30-map-calibration-state] 标定存取、网页地图切换与启动时的本地配置恢复
  function closeFilterPopover() {
    if (!filterPopoverOpen && activeSubKind === null) return
    filterPopoverOpen = false
    activeSubKind = null
    notifyUI()
  }

  function closeFollowPopover() {
    if (!followPopoverOpen) return
    followPopoverOpen = false
    notifyUI()
  }

  function toggleFollowPopover() {
    if (followPopoverOpen) {
      closeFollowPopover()
      return
    }
    closeFilterPopover()
    if (apiSettings.open) closeApiSettingsPanel()
    if (calibration.open) setCalibrationOpen(false)
    followPopoverOpen = true
    notifyUI()
  }

  function newCalibrationPoint() {
    return { lat: null, lng: null, x: '', z: '', entityLabel: '' }
  }

  function parseCalibrationPoints(raw) {
    if (!Array.isArray(raw)) return []
    const points = []
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue
      const lat = toNumber(item.lat)
      const lng = toNumber(item.lng)
      points.push({
        lat: lat === undefined ? null : lat,
        lng: lng === undefined ? null : lng,
        x: item.x !== undefined && item.x !== null ? String(item.x) : '',
        z: item.z !== undefined && item.z !== null ? String(item.z) : '',
        entityLabel: typeof item.entityLabel === 'string' ? item.entityLabel : '',
      })
    }
    return points
  }

  function cloneCalibrationPoints(points) {
    return Array.isArray(points) ? points.map((point) => ({ ...point })) : []
  }

  function cloneWorldTransform(transform) {
    return transform ? { ...transform } : null
  }

  function parseWorldTransform(raw) {
    if (!raw || typeof raw !== 'object') return null
    const fields = ['a11', 'a12', 'b1', 'a21', 'a22', 'b2']
    if (!fields.every((field) => Number.isFinite(toNumber(raw[field])))) return null
    return Object.fromEntries(fields.map((field) => [field, toNumber(raw[field])]))
  }

  function readWebMapIdFromLocation() {
    try {
      const hash = String(pageWindow.location.hash || '')
      const match = /^#?\/map\/(\d+)(?:[/?]|$)/.exec(hash)
      if (match) return match[1]
    } catch {
      // ignore location failures
    }
    return null
  }

  function defaultWebMapName(webMapId) {
    return WEB_MAP_NAMES[webMapId] || '未命名区域'
  }

  function formatGameSceneLabel(sceneId) {
    if (sceneId === null || sceneId === undefined || sceneId === '') return '-'
    return `${sceneId}（${GAME_SCENE_NAMES[sceneId] || '未知场景'}）`
  }

  function defaultCalibrationForWebMap(webMapId) {
    const defaults = DEFAULT_MAP_CALIBRATIONS[webMapId]
    if (!defaults) return null
    return {
      worldToOfficial: cloneWorldTransform(defaults.worldToOfficial),
      calibrationPoints: cloneCalibrationPoints(defaults.calibrationPoints),
    }
  }

  function normalizeCalibrationRecord(webMapId, raw) {
    const source = raw && typeof raw === 'object' ? raw : {}
    let transform = parseWorldTransform(source.worldToOfficial)
    let points = parseCalibrationPoints(source.calibrationPoints)
    const defaults = defaultCalibrationForWebMap(webMapId)
    if (defaults) {
      if (!transform) transform = defaults.worldToOfficial
      if (!points.length) points = defaults.calibrationPoints
    }
    return { worldToOfficial: transform, calibrationPoints: points }
  }

  function initializeMapCalibrations(saved) {
    if (
      saved &&
      typeof saved === 'object' &&
      saved.mapCalibrations &&
      typeof saved.mapCalibrations === 'object' &&
      !Array.isArray(saved.mapCalibrations)
    ) {
      for (const [webMapId, raw] of Object.entries(saved.mapCalibrations)) {
        if (!/^\d+$/.test(webMapId) || !raw || typeof raw !== 'object') continue
        mapCalibrations[webMapId] = normalizeCalibrationRecord(webMapId, raw)
      }
    } else if (saved && typeof saved === 'object') {
      // 兼容旧版单份全局标定：它对应提瓦特大陆网页地图 #2。
      const legacyPoints = parseCalibrationPoints(saved.calibrationPoints)
      mapCalibrations[DEFAULT_WEB_MAP_ID] = {
        worldToOfficial:
          parseWorldTransform(saved.worldToOfficial) ||
          cloneWorldTransform(DEFAULT_WORLD_TO_OFFICIAL),
        calibrationPoints: legacyPoints.length
          ? legacyPoints
          : cloneCalibrationPoints(DEFAULT_CALIBRATION_POINTS),
      }
    }
    for (const webMapId of Object.keys(DEFAULT_MAP_CALIBRATIONS)) {
      if (!mapCalibrations[webMapId]) {
        mapCalibrations[webMapId] = normalizeCalibrationRecord(webMapId, null)
      }
    }
  }

  function loadCalibrationForWebMap(webMapId) {
    const record = mapCalibrations[webMapId]
    CONFIG.worldToOfficial = record
      ? cloneWorldTransform(record.worldToOfficial)
      : null
    calibration.points = record
      ? cloneCalibrationPoints(record.calibrationPoints)
      : []
  }

  function syncActiveCalibrationToStore() {
    const webMapId = activeWebMapId || DEFAULT_WEB_MAP_ID
    const transform = cloneWorldTransform(CONFIG.worldToOfficial)
    const points = cloneCalibrationPoints(calibration.points)
    if (webMapId !== DEFAULT_WEB_MAP_ID && !transform && !points.length) {
      delete mapCalibrations[webMapId]
      return
    }
    mapCalibrations[webMapId] = {
      worldToOfficial: transform,
      calibrationPoints: points,
    }
  }

  function switchActiveWebMap(nextWebMapId) {
    const webMapId = String(nextWebMapId || '')
    if (!/^\d+$/.test(webMapId) || webMapId === activeWebMapId) return false
    syncActiveCalibrationToStore()
    activeWebMapId = webMapId
    loadCalibrationForWebMap(webMapId)
    calibration.pickIndex = null
    calibration.pickEntityIndex = null
    calibration.error = ''
    calibration.message = ''
    followPlayerAnchor = null
    if (overlay) clearSelection()
    updateCalibrationCursor()
    renderCalibrationPanel()
    scheduleDraw()
    // 每次切换网页地图后，在可用的地图实例和标定上自动定位一次玩家。
    autoLocateAfterWebMapSwitch = { webMapId, locatedMap: null }
    tryAutoLocateAfterMapSwitch()
    return true
  }

  let initialSavedConfig = null
  try {
    const saved = JSON.parse(pageWindow.localStorage.getItem('gi-live-map-config') || 'null')
    if (saved && typeof saved === 'object') {
      initialSavedConfig = saved
      if (typeof saved.rotateWithHeading === 'boolean') {
        rotateWithHeadingEnabled = saved.rotateWithHeading
      }
      if (typeof saved.autoSwitchWebMapEnabled === 'boolean') {
        autoSwitchWebMapEnabled = saved.autoSwitchWebMapEnabled
      }
      if (typeof saved.hideWebMapUiEnabled === 'boolean') {
        hideWebMapUiEnabled = saved.hideWebMapUiEnabled
      }
      if (saved.mapTransform && typeof saved.mapTransform === 'object') {
        Object.assign(CONFIG.mapTransform, saved.mapTransform)
      }
      if (saved.officialToMap && typeof saved.officialToMap === 'object') {
        Object.assign(CONFIG.officialToMap, saved.officialToMap)
      }
      if (saved.entityFilters && typeof saved.entityFilters === 'object') {
        for (const kind of ENTITY_FILTER_KINDS) {
          if (typeof saved.entityFilters[kind] === 'boolean') {
            entityFilters[kind] = saved.entityFilters[kind]
          }
        }
      }
      if (saved.entitySubFilters && typeof saved.entitySubFilters === 'object') {
        for (const kind of SUB_FILTER_KINDS) {
          const raw = saved.entitySubFilters[kind]
          if (!raw || typeof raw !== 'object') continue
          const map = {}
          for (const [key, value] of Object.entries(raw)) {
            if (typeof value === 'boolean') map[key] = value
          }
          entitySubFilters[kind] = map
        }
      }
    }
  } catch {
    // ignore localStorage failures
  }
  initializeMapCalibrations(initialSavedConfig)
  activeWebMapId = readWebMapIdFromLocation() || DEFAULT_WEB_MAP_ID
  loadCalibrationForWebMap(activeWebMapId)
  syncWebMapUiHiding()
