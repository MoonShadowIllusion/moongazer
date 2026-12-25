// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea
// Modified from userscripts/src/60-live-state.js of genshin-sniffer at commit 37feb14.
  // [60-live-state] 实时状态、包应用与统一的帧绘制调度
  // ---------------- live state (mirrors genshin-web-v4/src/live/state.ts) ----------------

  const live = {
    epoch: 0,
    cursor: 0,
    sceneId: null,
    playerEntityId: null,
    playerPos: null,
    playerYaw: null,
    playerUpdatedAt: null,
    playerUid: '',
    playerNickname: '',
    entities: new Map(),
    lastUpdate: null,
    lastTime: null,
  }

  let entityStatsCache = null

  function invalidateEntityStatsCache() {
    entityStatsCache = null
  }

  function getEntityStats() {
    if (entityStatsCache) return entityStatsCache
    let hiddenEntities = 0
    for (const entity of live.entities.values()) {
      if (!entity.pos || isLocalAvatar(entity)) continue
      if (!isEntityVisibleByFilter(entity)) hiddenEntities += 1
    }
    const totalEntities = live.entities.size
    entityStatsCache = {
      totalEntities,
      hiddenEntities,
      text: hiddenEntities > 0 ? `${totalEntities - hiddenEntities}/${totalEntities}` : String(totalEntities),
    }
    return entityStatsCache
  }

  function applyPlayerInfo(source) {
    if (!isRecord(source)) return
    const info = isRecord(source.player) ? source.player : null
    if (!info) return
    const uid = info.uid === undefined || info.uid === null ? '' : String(info.uid).trim()
    const nickname =
      info.nickname === undefined || info.nickname === null ? '' : String(info.nickname).trim()
    let changed = false
    if (uid && uid !== live.playerUid) {
      live.playerUid = uid
      changed = true
    }
    if (nickname && nickname !== live.playerNickname) {
      live.playerNickname = nickname
      changed = true
    }
    if (changed) notifyUI()
  }

  // Nearby party members are sent as avatars too. Only the avatar whose UID
  // matches the logged-in player can control the player's marker.
  function isLocalAvatar(entity) {
    if (entity.kind !== 'avatar') return false
    if (live.playerUid) return entity.avatarUid === live.playerUid
    return live.playerEntityId === null || entity.id === live.playerEntityId
  }

  function clearSceneData() {
    live.entities.clear()
    live.playerPos = null
    live.playerYaw = null
    live.playerUpdatedAt = null
    invalidateEntityStatsCache()
  }

  function resetLiveDataForEndpoint() {
    followPlayerAnchor = null
    lastObservedSceneId = null
    live.epoch = 0
    live.cursor = 0
    live.sceneId = null
    live.playerEntityId = null
    live.playerPos = null
    live.playerYaw = null
    live.playerUpdatedAt = null
    live.playerUid = ''
    live.playerNickname = ''
    live.entities.clear()
    live.lastUpdate = null
    live.lastTime = null
    invalidateEntityStatsCache()
    LIVE_CMDS = [...DEFAULT_LIVE_CMDS]
    if (overlay) {
      overlay.selection = null
      hidePopup()
    }
    scheduleDraw()
    notifyUI()
  }

  function adoptScene(sceneId, clearIfInitial) {
    const previous = live.sceneId
    if (previous === sceneId) return false
    live.sceneId = sceneId
    if (previous !== null || clearIfInitial) clearSceneData()
    return true
  }

  function navigateToWebMap(targetWebMapId) {
    const target = String(targetWebMapId || '')
    if (!/^\d+$/.test(target)) return false
    if (readWebMapIdFromLocation() === target) return false
    const nextHash = `#/map/${target}`
    try {
      pageWindow.location.hash = nextHash
      return true
    } catch {
      return false
    }
  }

  function syncWebMapWithGameScene() {
    if (live.sceneId === null || live.sceneId === undefined) {
      lastObservedSceneId = null
      return false
    }
    if (!autoSwitchWebMapEnabled) return false
    const sceneId = String(live.sceneId).trim()
    if (!sceneId || sceneId === lastObservedSceneId) return false
    lastObservedSceneId = sceneId
    const targetWebMapId = SCENE_WEB_MAP_IDS[sceneId]
    if (!targetWebMapId) return false
    return navigateToWebMap(targetWebMapId)
  }

  function handleWebMapRouteChange() {
    const webMapId = readWebMapIdFromLocation()
    if (!webMapId || webMapId === activeWebMapId) return false
    // 只切换标定。站点可能重建 Leaflet 实例，也可能复用原实例：
    // - 复用时会继续使用现有 HUD 和叠加层；
    // - 重建时由下面的 initialize hook 接管新地图，attachMap 再替换旧叠加层。
    // 不在这里提前 detach，避免新地图实例的创建时机晚于 hashchange 时 HUD 丢失。
    return switchActiveWebMap(webMapId)
  }

  function updatePacketMeta(packet, ts) {
    live.lastUpdate = ts
    if (typeof packet.time === 'string' && packet.time) live.lastTime = packet.time
  }

  function applyMotionUpdates(updates, ts) {
    for (const motion of updates) {
      const entity = live.entities.get(motion.entityId)
      const isPlayer =
        (live.playerEntityId !== null && motion.entityId === live.playerEntityId) ||
        (Boolean(live.playerUid) &&
          entity !== undefined &&
          entity.kind === 'avatar' &&
          entity.avatarUid === live.playerUid)
      if (isPlayer) {
        live.playerEntityId = motion.entityId
        if (motion.rot && Number.isFinite(motion.rot.y)) live.playerYaw = motion.rot.y
        if (motion.pos) {
          live.playerPos = motion.pos
          live.playerUpdatedAt = ts
        }
        continue
      }
      if (!entity) continue
      const posChanged =
        motion.pos !== null &&
        (!entity.pos ||
          entity.pos.x !== motion.pos.x ||
          entity.pos.y !== motion.pos.y ||
          entity.pos.z !== motion.pos.z)
      const rotChanged =
        motion.rot !== null &&
        (!entity.rot ||
          entity.rot.x !== motion.rot.x ||
          entity.rot.y !== motion.rot.y ||
          entity.rot.z !== motion.rot.z)
      if (!posChanged && !rotChanged) continue
      if (motion.pos !== null) entity.pos = motion.pos
      if (motion.rot !== null) entity.rot = motion.rot
      entity.updatedAt = ts
    }
  }

  function applyPacket(packet) {
    if (!isRecord(packet)) return
    const cmd = packetCommand(packet)
    const ts = toNumber(packet.ts) ?? Date.now()

    switch (cmd) {
      case '0x5c60': {
        updatePacketMeta(packet, ts)
        for (const entity of parseAppearEntities(packet.body, ts)) {
          live.entities.set(entity.id, entity)
          if (isLocalAvatar(entity)) {
            live.playerEntityId = entity.id
            if (entity.rot && Number.isFinite(entity.rot.y)) live.playerYaw = entity.rot.y
            if (entity.pos) {
              live.playerPos = entity.pos
              live.playerUpdatedAt = ts
            }
          }
        }
        break
      }
      case '0x128a': {
        updatePacketMeta(packet, ts)
        applyMotionUpdates(parseEntityMotion(packet.body), ts)
        break
      }
      case '0x1111': {
        updatePacketMeta(packet, ts)
        applyMotionUpdates(parseServerMotion(packet.body), ts)
        break
      }
      case '0x5229': {
        updatePacketMeta(packet, ts)
        for (const id of parseDisappearIds(packet.body)) {
          live.entities.delete(id)
        }
        break
      }
      case '0x0935': {
        updatePacketMeta(packet, ts)
        const info = parseQueryPath(packet.body)
        if (info.sceneId !== null) adoptScene(info.sceneId, false)
        break
      }
      case '0x0f13': {
        updatePacketMeta(packet, ts)
        const sceneId = parseTeleportScene(packet.body, '10')
        if (sceneId !== null) {
          if (live.sceneId === sceneId) {
            clearSceneData()
          } else {
            adoptScene(sceneId, true)
          }
        } else {
          clearSceneData()
        }
        break
      }
      case '0x5cd9': {
        updatePacketMeta(packet, ts)
        const sceneId = parseTeleportScene(packet.body, '7')
        if (sceneId !== null && live.sceneId !== sceneId) adoptScene(sceneId, false)
        break
      }
    }
  }

  function applySnapshot(message) {
    applyPlayerInfo(message)
    const epoch = typeof message.epoch === 'number' ? message.epoch : live.epoch
    // Teleport and scene changes publish a snapshot in the same epoch after
    // clearing the scene. Keep the old anchor so the first position in the new
    // scene pans the map by the full displacement. Only a new stream invalidates it.
    if (epoch !== live.epoch) followPlayerAnchor = null
    live.epoch = epoch
    live.cursor = typeof message.cursor === 'number' ? message.cursor : 0
    live.sceneId = null
    live.playerEntityId = null
    live.playerPos = null
    live.playerYaw = null
    live.playerUpdatedAt = null
    live.entities.clear()
    live.lastUpdate = null
    live.lastTime = null
    if (Array.isArray(message.packets)) {
      for (const raw of message.packets) applyPacket(raw)
    }
    if (overlay) overlay.popupDirty = true
    invalidateEntityStatsCache()
    syncWebMapWithGameScene()
    tryAutoLocateAfterMapSwitch()
    notifyUI()
    scheduleDraw()
  }

  function applyPackets(message, expectedEpoch) {
    applyPlayerInfo(message)
    if (expectedEpoch !== undefined && live.epoch !== expectedEpoch) return
    if (!Array.isArray(message.packets)) return
    for (const raw of message.packets) applyPacket(raw)
    if (typeof message.cursor === 'number') live.cursor = message.cursor
    if (overlay) overlay.popupDirty = true
    invalidateEntityStatsCache()
    syncWebMapWithGameScene()
    tryAutoLocateAfterMapSwitch()
    notifyUI()
    scheduleDraw()
  }

  // ---------------- overlay rendering ----------------

  let officialMap = null
  let overlay = null
  let drawScheduled = false
  let followPlayerEnabled = false
  let followPlayerAnchor = null
  // 初次进入网页地图时，也在玩家位置第一次可用后自动定位一次。
  let autoLocateAfterWebMapSwitch = { webMapId: activeWebMapId, locatedMap: null }
  let mapIsDragging = false
  let mapIsZooming = false
  const MAP_OVERLAY_EVENTS = 'dragstart drag dragend zoomstart move zoom zoomend moveend viewreset resize zoomanim'
  let connectionText = '连接中...'
  let connectionState = 'connecting'
  let reconnectTimer = null
  let reconnectDelay = 1000

  function scheduleDraw() {
    if (drawScheduled) return
    drawScheduled = true
    requestAnimationFrame(() => {
      drawScheduled = false
      drawOverlay()
    })
  }
