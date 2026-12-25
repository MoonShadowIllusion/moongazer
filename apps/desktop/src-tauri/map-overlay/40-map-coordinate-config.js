// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea
// Modified from userscripts/src/40-map-coordinate-config.js of genshin-sniffer at commit 37feb14.
  // [40-map-coordinate-config] 坐标换算、接口设置保存、仿射标定求解与瓦片朝向
  const DEFAULT_LIVE_CMDS = ['0x5c60', '0x5229', '0x0935', '0x128a', '0x1111', '0x0f13', '0x5cd9']
  let LIVE_CMDS = [...DEFAULT_LIVE_CMDS]
  const SUBSCRIBE_ID = 'hoyolab-live-map'
  const WS_PACKET_PREFIX = '42/stream,'

  const KIND_COLORS = {
    monster: '#ef4444',
    animal: '#f472b6',
    npc: '#22c55e',
    chest: '#eab308',
    ore: '#14b8a6',
    valuable: '#d946ef',
    gadget: '#f97316',
    prop: '#94a3b8',
    environment: '#94a3b8',
    puzzle: '#8b5cf6',
    avatar: '#f59e0b',
    other: '#a855f7',
  }

  const KIND_LABELS = {
    avatar: '角色',
    monster: '怪物',
    animal: '动物',
    npc: 'NPC',
    chest: '宝箱',
    ore: '矿石',
    valuable: '贵重收集物',
    gadget: '收集物',
    prop: '场景道具',
    environment: '场景道具（未命名）',
    puzzle: '解密',
    other: '其他',
  }

  // 与 gi-cheat 的 name_data 表同源：/api/live/names 返回的几个 configID -> 名称映射
  const entityNames = {
    monster: {},
    animal: {},
    collectible: {},
    ore: {},
    valuable: {},
    chest: {},
    chest_variant: {},
    teleport: {},
    gadget: {},
    gadget_prefab: {},
    monster_prefab: {},
    animal_prefab: {},
    npc: {},
    avatar: {},
    entity_aliases: {},
    entity_kinds: {},
    grouped: {},
    loaded: false,
  }
  const CHEST_STATE_LABELS = {
    0x65: '锁定',
    0x68: '藤蔓',
    0x69: '冰冻',
    0x6a: '岩石',
  }

  // ---------------- coordinate transforms ----------------

  function worldToMap(x, z, transform) {
    const dx = (x - transform.origin_x) * transform.scale
    const dz = (z - transform.origin_z) * transform.scale
    const radians = (transform.rotation_deg * Math.PI) / 180
    const cos = Math.cos(radians)
    const sin = Math.sin(radians)
    const signX = transform.flip_x ? -1 : 1
    return [
      transform.offset_x + signX * (dx * cos - dz * sin),
      transform.offset_y + dx * sin + dz * cos,
    ]
  }

  function mapToOfficial(mx, my) {
    const t = CONFIG.officialToMap
    const det = t.a11 * t.a22 - t.a12 * t.a21
    const x = mx - t.bx
    const y = my - t.by
    return {
      lng: (t.a22 * x - t.a12 * y) / det,
      lat: (-t.a21 * x + t.a11 * y) / det,
    }
  }

  function worldToOfficial(x, z) {
    const t = CONFIG.worldToOfficial
    if (t) {
      return [
        t.a11 * x + t.a12 * z + t.b1,
        t.a21 * x + t.a22 * z + t.b2,
      ]
    }
    // 尚未单独标定的网页地图临时沿用提瓦特大陆的默认映射来显示玩家与实体；
    // 这只是可用的估算坐标，选择「地图标定」为当前地图应用标定后会改用它自己的映射。
    if (activeWebMapId !== DEFAULT_WEB_MAP_ID) {
      const fallback = DEFAULT_WORLD_TO_OFFICIAL
      return [
        fallback.a11 * x + fallback.a12 * z + fallback.b1,
        fallback.a21 * x + fallback.a22 * z + fallback.b2,
      ]
    }
    // mapTransform + officialToMap 是网页地图 #2 的旧版合并默认映射。
    const [mx, my] = worldToMap(x, z, CONFIG.mapTransform)
    const { lng, lat } = mapToOfficial(mx, my)
    return [lat, lng]
  }

  function saveConfig() {
    syncActiveCalibrationToStore()
    let saved = {}
    try {
      const parsed = JSON.parse(pageWindow.localStorage.getItem('gi-live-map-config') || 'null')
      if (parsed && typeof parsed === 'object') saved = parsed
    } catch {
      saved = {}
    }
    saved.rotateWithHeading = rotateWithHeadingEnabled
    saved.autoSwitchWebMapEnabled = autoSwitchWebMapEnabled
    saved.hideWebMapUiEnabled = hideWebMapUiEnabled
    saved.mapTransform = CONFIG.mapTransform
    saved.officialToMap = CONFIG.officialToMap
    const savedCalibrations = {}
    for (const [webMapId, record] of Object.entries(mapCalibrations)) {
      savedCalibrations[webMapId] = {
        worldToOfficial: cloneWorldTransform(record.worldToOfficial),
        calibrationPoints: record.calibrationPoints.map((point) => ({
          lat: point.lat,
          lng: point.lng,
          x: point.x,
          z: point.z,
          entityLabel: point.entityLabel || '',
        })),
      }
    }
    saved.mapCalibrations = savedCalibrations
    // 顶层的世界/官方坐标映射继续指向提瓦特大陆，保持旧版脚本可读。
    const teyvat =
      mapCalibrations[DEFAULT_WEB_MAP_ID] ||
      normalizeCalibrationRecord(DEFAULT_WEB_MAP_ID, null)
    saved.worldToOfficial = cloneWorldTransform(teyvat.worldToOfficial)
    saved.calibrationPoints = teyvat.calibrationPoints.map((point) => ({
      lat: point.lat,
      lng: point.lng,
      x: point.x,
      z: point.z,
      entityLabel: point.entityLabel || '',
    }))
    saved.entityFilters = { ...entityFilters }
    saved.entitySubFilters = {}
    for (const kind of SUB_FILTER_KINDS) {
      const map = entitySubFilters[kind]
      if (map && Object.keys(map).length) saved.entitySubFilters[kind] = { ...map }
    }
    try {
      pageWindow.localStorage.setItem('gi-live-map-config', JSON.stringify(saved))
    } catch {
      // ignore localStorage failures
    }
  }

  function solveSimilarityTransform(p1, p2) {
    const dx = p2.x - p1.x
    const dz = p2.z - p1.z
    const denom = dx * dx + dz * dz
    if (!(denom > 1e-9)) return { error: '两个标定点的游戏坐标不能相同' }
    const dlat = p2.lat - p1.lat
    const dlng = p2.lng - p1.lng
    const a = (dx * dlat + dz * dlng) / denom
    const b = (dx * dlng - dz * dlat) / denom
    return {
      transform: {
        a11: a,
        a12: -b,
        b1: p1.lat - a * p1.x + b * p1.z,
        a21: b,
        a22: a,
        b2: p1.lng - b * p1.x - a * p1.z,
      },
    }
  }

  function solveLinear3(matrix, rhs) {
    const m = matrix.map((row, i) => [...row, rhs[i]])
    for (let col = 0; col < 3; col += 1) {
      let pivot = col
      for (let row = col + 1; row < 3; row += 1) {
        if (Math.abs(m[row][col]) > Math.abs(m[pivot][col])) pivot = row
      }
      if (Math.abs(m[pivot][col]) < 1e-12) return null
      if (pivot !== col) {
        const tmp = m[pivot]
        m[pivot] = m[col]
        m[col] = tmp
      }
      const div = m[col][col]
      for (let j = col; j < 4; j += 1) m[col][j] /= div
      for (let row = 0; row < 3; row += 1) {
        if (row === col) continue
        const factor = m[row][col]
        if (factor === 0) continue
        for (let j = col; j < 4; j += 1) m[row][j] -= factor * m[col][j]
      }
    }
    return [m[0][3], m[1][3], m[2][3]]
  }

  function solveAffineTransform(points) {
    const ata = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ]
    const atLat = [0, 0, 0]
    const atLng = [0, 0, 0]
    for (const point of points) {
      const row = [point.x, point.z, 1]
      for (let i = 0; i < 3; i += 1) {
        for (let j = 0; j < 3; j += 1) ata[i][j] += row[i] * row[j]
        atLat[i] += row[i] * point.lat
        atLng[i] += row[i] * point.lng
      }
    }
    const latCoeffs = solveLinear3(ata, atLat)
    const lngCoeffs = solveLinear3(ata, atLng)
    if (!latCoeffs || !lngCoeffs) return { error: '标定点共线，无法拟合仿射变换' }
    return {
      transform: {
        a11: latCoeffs[0],
        a12: latCoeffs[1],
        b1: latCoeffs[2],
        a21: lngCoeffs[0],
        a22: lngCoeffs[1],
        b2: lngCoeffs[2],
      },
    }
  }

  function yawToCanvasAngle(yawDeg) {
    const yaw = (yawDeg * Math.PI) / 180
    if (officialMap && typeof officialMap.latLngToContainerPoint === 'function') {
      const base = live.playerPos || { x: 0, z: 0 }
      const step = 10
      const forwardX = Math.sin(yaw) * step
      const forwardZ = Math.cos(yaw) * step
      const [lat0, lng0] = worldToOfficial(base.x, base.z)
      const [lat1, lng1] = worldToOfficial(base.x + forwardX, base.z + forwardZ)
      if ([lat0, lng0, lat1, lng1].every(Number.isFinite)) {
        const p0 = officialMap.latLngToContainerPoint([lat0, lng0])
        const p1 = officialMap.latLngToContainerPoint([lat1, lng1])
        const vx = p1.x - p0.x
        const vy = p1.y - p0.y
        if (Math.hypot(vx, vy) > 1e-6) return Math.atan2(vx, -vy)
      }
    }
    if (activeWebMapId !== DEFAULT_WEB_MAP_ID) return 0
    const transform = CONFIG.mapTransform
    const forwardX = Math.sin(yaw)
    const forwardZ = Math.cos(yaw)
    const rotation = (transform.rotation_deg * Math.PI) / 180
    const cos = Math.cos(rotation)
    const sin = Math.sin(rotation)
    const signX = transform.flip_x ? -1 : 1
    const dx = signX * (forwardX * cos - forwardZ * sin)
    const dy = forwardX * sin + forwardZ * cos
    return Math.atan2(dx, -dy)
  }
