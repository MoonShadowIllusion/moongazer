// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea
// Modified from userscripts/src/65-calibration-editing.js of genshin-sniffer at commit 37feb14.
  // [65-calibration-editing] 交互标定、标定清除与标定面板重绘
  // ---------------- map calibration ----------------

  function formatCalibrationNumber(value) {
    return String(Math.round(value * 1000) / 1000)
  }

  function calibrationUsablePoints() {
    const points = []
    calibration.points.forEach((point, index) => {
      const x = toNumber(point.x)
      const z = toNumber(point.z)
      const lat = Number.isFinite(point.lat) ? point.lat : null
      const lng = Number.isFinite(point.lng) ? point.lng : null
      if (lat !== null && lng !== null && x !== undefined && z !== undefined) {
        points.push({ index, lat, lng, x, z })
      }
    })
    return points
  }

  function calibrationResidual(transform, points) {
    if (!officialMap || typeof officialMap.latLngToContainerPoint !== 'function') return null
    let max = 0
    let sumSq = 0
    let count = 0
    for (const point of points) {
      const lat = transform.a11 * point.x + transform.a12 * point.z + transform.b1
      const lng = transform.a21 * point.x + transform.a22 * point.z + transform.b2
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue
      const actual = officialMap.latLngToContainerPoint([point.lat, point.lng])
      const predicted = officialMap.latLngToContainerPoint([lat, lng])
      if (
        !Number.isFinite(actual.x) ||
        !Number.isFinite(actual.y) ||
        !Number.isFinite(predicted.x) ||
        !Number.isFinite(predicted.y)
      ) {
        continue
      }
      const distance = Math.hypot(actual.x - predicted.x, actual.y - predicted.y)
      max = Math.max(max, distance)
      sumSq += distance * distance
      count += 1
    }
    if (!count) return null
    return { max, rms: Math.sqrt(sumSq / count) }
  }

  function updateCalibrationCursor() {
    if (!overlay) return
    overlay.container.style.cursor =
      calibration.open &&
      (calibration.pickIndex !== null || calibration.pickEntityIndex !== null)
        ? 'crosshair'
        : ''
  }

  function updateCalibrationStatus() {
    notifyUI()
  }

  function setCalibrationOpen(open) {
    calibration.open = open
    calibration.pickIndex = null
    calibration.pickEntityIndex = null
    calibration.error = ''
    if (open && apiSettings.open) {
      apiSettings.open = false
    }
    if (open) closeFollowPopover()
    updateCalibrationCursor()
    renderCalibrationPanel()
    scheduleDraw()
  }

  function toggleCalibrationPanel() {
    setCalibrationOpen(!calibration.open)
  }

  function closeApiSettingsPanel() {
    apiSettings.open = false
    notifyUI()
  }

  function toggleApiSettingsPanel() {
    if (apiSettings.open) {
      closeApiSettingsPanel()
      return
    }
    setCalibrationOpen(false)
    closeFilterPopover()
    closeFollowPopover()
    apiSettings.open = true
    notifyUI()
  }
  function currentWorldTransform() {
    if (CONFIG.worldToOfficial) return { ...CONFIG.worldToOfficial }
    if (activeWebMapId !== DEFAULT_WEB_MAP_ID) return null
    const [b1, b2] = worldToOfficial(0, 0)
    const [xLat, xLng] = worldToOfficial(1, 0)
    const [zLat, zLng] = worldToOfficial(0, 1)
    if (![b1, b2, xLat, xLng, zLat, zLng].every(Number.isFinite)) return null
    return {
      a11: xLat - b1,
      a12: zLat - b1,
      b1,
      a21: xLng - b2,
      a22: zLng - b2,
      b2,
    }
  }

  function applyCalibration() {
    const points = calibrationUsablePoints()
    if (points.length < 1) {
      calibration.error = '至少需要 1 个完整的标定点（实体或 X/Z + 地图选点）'
      calibration.message = ''
      updateCalibrationStatus()
      return
    }
    let result
    if (points.length === 1) {
      const base = currentWorldTransform()
      if (!base) {
        calibration.error =
          '当前网页地图尚未标定：至少需要 2 个完整标定点（2 点为相似变换，3 点及以上为仿射）'
        calibration.message = ''
        updateCalibrationStatus()
        return
      }
      const point = points[0]
      const predLat = base.a11 * point.x + base.a12 * point.z + base.b1
      const predLng = base.a21 * point.x + base.a22 * point.z + base.b2
      result = {
        transform: {
          ...base,
          b1: base.b1 + (point.lat - predLat),
          b2: base.b2 + (point.lng - predLng),
        },
      }
    } else if (points.length === 2) {
      result = solveSimilarityTransform(points[0], points[1])
    } else {
      result = solveAffineTransform(points)
    }
    if (result.error || !result.transform) {
      calibration.error = result.error || '标定计算失败'
      calibration.message = ''
      updateCalibrationStatus()
      return
    }
    const transform = result.transform
    if (!Object.values(transform).every(Number.isFinite)) {
      calibration.error = '标定结果包含无效数值'
      calibration.message = ''
      updateCalibrationStatus()
      return
    }
    const residual = calibrationResidual(transform, points)
    CONFIG.worldToOfficial = transform
    followPlayerAnchor = null
    calibration.pickIndex = null
    calibration.pickEntityIndex = null
    calibration.error = ''
    calibration.message =
      `已应用网页地图 ${activeWebMapId} 的标定：${points.length} 个点（${
        points.length === 1 ? '仅平移' : points.length === 2 ? '相似' : '仿射'
      }` +
      `${residual ? `，最大偏差 ${residual.max.toFixed(2)} px` : ''}）`
    updateCalibrationCursor()
    saveConfig()
    renderCalibrationPanel()
    scheduleDraw()
    tryAutoLocateAfterMapSwitch()
  }

  function clearCalibration() {
    const webMapId = activeWebMapId
    const defaults = defaultCalibrationForWebMap(webMapId)
    const confirmText = defaults
      ? `恢复网页地图 ${webMapId}（${defaultWebMapName(webMapId)}）的代码内默认标定并重置标定点？`
      : `清除网页地图 ${webMapId}（${defaultWebMapName(webMapId)}）的标定并重置标定点？`
    if (!pageWindow.confirm(confirmText)) return
    if (defaults) {
      CONFIG.worldToOfficial = cloneWorldTransform(defaults.worldToOfficial)
      calibration.points = cloneCalibrationPoints(defaults.calibrationPoints)
      calibration.message = `已恢复网页地图 ${webMapId} 的代码内默认标定`
    } else {
      CONFIG.worldToOfficial = null
      calibration.points = []
      calibration.message = `已清除网页地图 ${webMapId} 的标定（临时沿用默认坐标映射）`
    }
    followPlayerAnchor = null
    calibration.pickIndex = null
    calibration.pickEntityIndex = null
    calibration.error = ''
    updateCalibrationCursor()
    saveConfig()
    renderCalibrationPanel()
    scheduleDraw()
  }

  function renderCalibrationPanel() {
    updateCalibrationCursor()
    notifyUI()
  }
