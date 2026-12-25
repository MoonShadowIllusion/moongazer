// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea
// Modified from userscripts/src/90-popup-render.js of genshin-sniffer at commit 37feb14.
  // [90-popup-render] 命中测试、弹窗内容生成、Canvas 绘制与剪贴板
  function formatNumber(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return '-'
    return String(Math.round(value * 100) / 100)
  }

  function copyTextToClipboard(text) {
    if (typeof GM_setClipboard === 'function') {
      try {
        GM_setClipboard(text, 'text')
        return Promise.resolve(true)
      } catch {
        // fall through to navigator/textarea
      }
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard
        .writeText(text)
        .then(() => true)
        .catch(() => legacyCopyText(text))
    }
    return Promise.resolve(legacyCopyText(text))
  }

  function legacyCopyText(text) {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.cssText = 'position:fixed;left:-9999px;top:-9999px;opacity:0;'
    document.body.appendChild(textarea)
    textarea.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    textarea.remove()
    return ok
  }

  function formatTime(ts) {
    if (typeof ts !== 'number' || !Number.isFinite(ts)) return '-'
    try {
      return new Date(ts).toLocaleTimeString('zh-CN', { hour12: false })
    } catch {
      return '-'
    }
  }

  function formatMeters(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return '-'
    const rounded = Math.round(value * 10) / 10
    return `${rounded}m`
  }

  function formatDistanceFromPlayer(entityPos, playerPos) {
    if (
      !entityPos ||
      !playerPos ||
      !Number.isFinite(entityPos.x) ||
      !Number.isFinite(entityPos.y) ||
      !Number.isFinite(entityPos.z) ||
      !Number.isFinite(playerPos.x) ||
      !Number.isFinite(playerPos.y) ||
      !Number.isFinite(playerPos.z)
    ) {
      return '-'
    }
    const dx = entityPos.x - playerPos.x
    const dy = entityPos.y - playerPos.y
    const dz = entityPos.z - playerPos.z
    return formatMeters(Math.hypot(dx, dy, dz))
  }

  function formatHeightFromPlayer(entityPos, playerPos) {
    if (
      !entityPos ||
      !playerPos ||
      !Number.isFinite(entityPos.y) ||
      !Number.isFinite(playerPos.y)
    ) {
      return '-'
    }
    const roundedDelta = Math.round((entityPos.y - playerPos.y) * 10) / 10
    if (roundedDelta === 0) return '与玩家同高'
    return `${roundedDelta > 0 ? '在上方' : '在下方'} ${formatMeters(Math.abs(roundedDelta))}`
  }

  function hitTest(x, y) {
    if (!overlay) return null
    let best = null
    let bestDistanceSquared = Infinity
    const hitTargets = overlay.hitTargets
    for (let index = 0; index < overlay.hitTargetCount; index += 1) {
      const target = hitTargets[index]
      const dx = x - target.x
      const dy = y - target.y
      if (dx < -target.radius || dx > target.radius) continue
      if (dy < -target.radius || dy > target.radius) continue
      const distanceSquared = dx * dx + dy * dy
      if (
        distanceSquared <= target.radius * target.radius &&
        distanceSquared < bestDistanceSquared
      ) {
        best = target
        bestDistanceSquared = distanceSquared
      }
    }
    return best ? { type: best.type, id: best.id } : null
  }

  function selectTarget(target) {
    if (!overlay) return
    overlay.selection =
      target.type === 'player' ? { type: 'player' } : { type: 'entity', id: target.id }
    overlay.popupSignature = ''
    overlay.popupDirty = true
    scheduleDraw()
  }

  function hidePopup() {
    if (!overlay) return
    const hadPopup = overlay.popupData || overlay.popupPoint
    overlay.popupData = null
    overlay.popupPoint = null
    overlay.popupSignature = ''
    overlay.popupCopyText = ''
    overlay.popupDirty = true
    if (hadPopup) notifyUI()
  }

  function clearSelection() {
    if (!overlay) return
    overlay.selection = null
    hidePopup()
    scheduleDraw()
  }

  function popupData(selection) {
    if (!selection) return null
    if (selection.type === 'player') {
      if (!live.playerPos) return null
      const avatarEntity =
        live.playerEntityId !== null ? live.entities.get(live.playerEntityId) : null
      const avatarId = avatarEntity?.configId
      const avatarName =
        avatarId !== null && avatarId !== undefined
          ? lookupEntityNameById('avatar', String(avatarId))
          : ''
      const rows = []
      if (avatarName || (avatarId !== null && avatarId !== undefined)) {
        rows.push(['角色', avatarName ? `${avatarName} (${avatarId})` : String(avatarId)])
      }
      rows.push(
        ['实体 ID', live.playerEntityId ?? '-'],
        ['场景', live.sceneId ?? '-'],
        [
          '坐标',
          `(${formatNumber(live.playerPos.x)}, ${formatNumber(live.playerPos.y)}, ${formatNumber(live.playerPos.z)})`,
        ],
        [
          '朝向',
          live.playerYaw !== null && Number.isFinite(live.playerYaw)
            ? `${formatNumber(live.playerYaw)}°`
            : '-',
        ],
        ['更新', formatTime(live.playerUpdatedAt)],
      )
      return {
        title: avatarName ? `玩家 · ${avatarName}` : '玩家',
        rows,
      }
    }
    const entity = live.entities.get(selection.id)
    if (!entity) return null
    const resolvedName = resolveEntityName(entity)
    const configIdText =
      entity.configId !== null && entity.configId !== undefined ? String(entity.configId) : '-'
    const kindLabel =
      entity.kind === 'avatar'
        ? AVATAR_FILTER_TEAMMATE
        : KIND_LABELS[entity.kind] || entity.kind || '其他'
    const rows = [
      ['类型', kindLabel],
      ['实体 ID', entity.id],
      ['配置 ID', configIdText],
    ]
    if (entity.groupConfigId !== null && entity.groupConfigId !== undefined) {
      rows.push(['分组配置 ID', String(entity.groupConfigId)])
    }
    rows.push(
      [
        '分组 ID',
        entity.groupId !== null && entity.groupId !== undefined ? String(entity.groupId) : '-',
      ],
      [
        '坐标',
        entity.pos
          ? `(${formatNumber(entity.pos.x)}, ${formatNumber(entity.pos.y)}, ${formatNumber(entity.pos.z)})`
          : '-',
      ],
      ['场景', live.sceneId ?? '-'],
      ['更新', formatTime(entity.updatedAt)],
    )
    return {
      title: resolvedName || kindLabel,
      rows,
      footerRows: [
        ['距离玩家', formatDistanceFromPlayer(entity.pos, live.playerPos)],
        ['相对高度', formatHeightFromPlayer(entity.pos, live.playerPos)],
      ],
    }
  }

  function updatePopupContent(selection) {
    if (!overlay) return false
    if (!overlay.popupDirty && overlay.popupData) return true
    const data = popupData(selection)
    if (!data) {
      hidePopup()
      return false
    }
    overlay.popupDirty = false
    const signature = JSON.stringify(data)
    if (signature !== overlay.popupSignature) {
      overlay.popupSignature = signature
      overlay.popupData = data
      const allRows = [...data.rows, ...(data.footerRows || [])]
      overlay.popupCopyText = [data.title, ...allRows.map(([label, value]) => `${label}: ${value}`)].join('\n')
      notifyUI()
    }
    return true
  }

  function positionPopup(point) {
    if (!overlay) return
    const next = point ? { x: point.x, y: point.y } : null
    const prev = overlay.popupPoint
    if (
      next &&
      prev &&
      Math.abs(prev.x - next.x) < 0.5 &&
      Math.abs(prev.y - next.y) < 0.5
    ) {
      return
    }
    overlay.popupPoint = next
    notifyUI()
  }

  function drawEntityDot(ctx, x, y, kind) {
    const color = KIND_COLORS[kind] || KIND_COLORS.other
    ctx.beginPath()
    ctx.arc(x, y, 4.5, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.strokeStyle = 'rgba(2,6,23,0.9)'
    ctx.stroke()
  }

  function drawLabel(ctx, text, x, y) {
    ctx.font = '12px "Microsoft YaHei", system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 3
    ctx.strokeStyle = 'rgba(2,6,23,0.9)'
    ctx.strokeText(text, x, y)
    ctx.fillStyle = '#f8fafc'
    ctx.fillText(text, x, y)
  }

  function drawAvatarArrow(ctx, x, y, yaw, mapRotation, fillColor, strokeColor) {
    ctx.save()
    ctx.translate(x, y)

    if (yaw !== null && Number.isFinite(yaw)) {
      ctx.rotate(yawToCanvasAngle(yaw) + mapRotation)
      ctx.beginPath()
      ctx.moveTo(0, -10)
      ctx.lineTo(6.5, 7.5)
      ctx.lineTo(0, 3.5)
      ctx.lineTo(-6.5, 7.5)
      ctx.closePath()
      ctx.fillStyle = fillColor
      ctx.strokeStyle = strokeColor
      ctx.lineWidth = 2
      ctx.lineJoin = 'round'
      ctx.fill()
      ctx.stroke()
    } else {
      ctx.beginPath()
      ctx.arc(0, 0, 4, 0, Math.PI * 2)
      ctx.fillStyle = fillColor
      ctx.strokeStyle = strokeColor
      ctx.lineWidth = 2
      ctx.fill()
      ctx.stroke()
    }
    ctx.restore()
  }

  function drawPlayerArrow(ctx, x, y, yaw, mapRotation = 0) {
    drawAvatarArrow(ctx, x, y, yaw, mapRotation, '#f8fafc', '#0ea5e9')
  }

  // 队友实体的 name 是玩家昵称，角色名从本地名称表查找。
  function formatAvatarLabel(entity) {
    const playerName = typeof entity.name === 'string' ? entity.name.trim() : ''
    if (!playerName) return resolveEntityName(entity)
    const characterName = resolveEntityName(entity).trim()
    return characterName && characterName !== playerName
      ? `「${playerName}」${characterName}`
      : `「${playerName}」`
  }

  function drawCalibrationMarkers(ctx, map) {
    if (!calibration.open) return
    calibration.points.forEach((point, index) => {
      if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return
      const rawActual = map.latLngToContainerPoint([point.lat, point.lng])
      if (!Number.isFinite(rawActual.x) || !Number.isFinite(rawActual.y)) return
      const actual = rotateOverlayPoint(rawActual)
      const x = toNumber(point.x)
      const z = toNumber(point.z)
      let predicted = null
      if (x !== undefined && z !== undefined) {
        const [lat, lng] = worldToOfficial(x, z)
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          const p = map.latLngToContainerPoint([lat, lng])
          if (Number.isFinite(p.x) && Number.isFinite(p.y)) predicted = rotateOverlayPoint(p)
        }
      }
      if (predicted) {
        ctx.save()
        ctx.beginPath()
        ctx.setLineDash([4, 3])
        ctx.moveTo(actual.x, actual.y)
        ctx.lineTo(predicted.x, predicted.y)
        ctx.strokeStyle = 'rgba(56,189,248,0.85)'
        ctx.lineWidth = 1.5
        ctx.stroke()
        ctx.setLineDash([])
        ctx.beginPath()
        ctx.moveTo(predicted.x - 5, predicted.y)
        ctx.lineTo(predicted.x + 5, predicted.y)
        ctx.moveTo(predicted.x, predicted.y - 5)
        ctx.lineTo(predicted.x, predicted.y + 5)
        ctx.strokeStyle = '#38bdf8'
        ctx.lineWidth = 2
        ctx.stroke()
        ctx.restore()
      }
      ctx.save()
      ctx.beginPath()
      ctx.arc(actual.x, actual.y, 6, 0, Math.PI * 2)
      ctx.strokeStyle = '#f59e0b'
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(actual.x - 3, actual.y)
      ctx.lineTo(actual.x + 3, actual.y)
      ctx.moveTo(actual.x, actual.y - 3)
      ctx.lineTo(actual.x, actual.y + 3)
      ctx.strokeStyle = '#f59e0b'
      ctx.lineWidth = 1.5
      ctx.stroke()
      ctx.restore()
      drawLabel(ctx, String.fromCharCode(65 + (index % 26)), actual.x, actual.y - 9)
    })
  }

  function drawOverlay() {
    if (!overlay || !officialMap) return
    resizeCanvas()
    const ctx = overlay.ctx
    const width = overlay.width
    const height = overlay.height
    const dpr = overlay.dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, height)

    const map = officialMap
    if (followPlayerEnabled) followPlayerOnMap(map)
    updateOverlayRotation(map)
    const zoom = typeof map.getZoom === 'function' ? map.getZoom() : 0
    const showLabels = zoom >= -1

    const hitTargets = overlay.hitTargets
    let hitTargetCount = 0
    const addHitTarget = (type, id, x, y, radius) => {
      const target = hitTargets[hitTargetCount]
      if (target) {
        target.type = type
        target.id = id
        target.x = x
        target.y = y
        target.radius = radius
      } else {
        hitTargets[hitTargetCount] = { type, id, x, y, radius }
      }
      hitTargetCount += 1
    }
    if (overlay.selection) {
      if (overlay.selection.type === 'player') {
        if (!live.playerPos || !isPlayerMarkerVisibleByFilter()) clearSelection()
      } else {
        const selectedEntity = live.entities.get(overlay.selection.id)
        if (!selectedEntity || !isEntityVisibleByFilter(selectedEntity)) clearSelection()
      }
    }
    let selectedPoint = null

    const project = (worldX, worldZ) => {
      const [lat, lng] = worldToOfficial(worldX, worldZ)
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
      const point = map.latLngToContainerPoint([lat, lng])
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return null
      return rotateOverlayPoint(point)
    }

    for (const entity of live.entities.values()) {
      if (!entity.pos || (entity.kind === 'avatar' && isLocalAvatar(entity))) continue
      if (!isEntityVisibleByFilter(entity)) continue
      const point = project(entity.pos.x, entity.pos.z)
      if (!point) continue
      if (point.x < -40 || point.y < -40 || point.x > width + 40 || point.y > height + 40) continue
      const mapRotation = overlay.rotationInputActive ? overlay.rotationAngle : 0
      const teammate = entity.kind === 'avatar'
      if (teammate) {
        const yaw = entity.rot && Number.isFinite(entity.rot.y) ? entity.rot.y : 0
        drawAvatarArrow(ctx, point.x, point.y, yaw, mapRotation, KIND_COLORS.avatar, '#0f172a')
      } else {
        drawEntityDot(ctx, point.x, point.y, entity.kind)
      }
      const entityLabel = teammate ? formatAvatarLabel(entity) : resolveEntityName(entity)
      if (showLabels && entityLabel) {
        drawLabel(ctx, entityLabel, point.x, point.y - (teammate ? 12 : 8))
      }
      addHitTarget('entity', entity.id, point.x, point.y, teammate ? 14 : 12)
      if (
        overlay.selection &&
        overlay.selection.type === 'entity' &&
        overlay.selection.id === entity.id
      ) {
        selectedPoint = point
        ctx.beginPath()
        ctx.arc(point.x, point.y, teammate ? 12 : 7.5, 0, Math.PI * 2)
        ctx.strokeStyle = 'rgba(248,250,252,0.9)'
        ctx.lineWidth = 1.5
        ctx.stroke()
      }
    }

    if (live.playerPos && isPlayerMarkerVisibleByFilter()) {
      const point = project(live.playerPos.x, live.playerPos.z)
      if (point && point.x > -40 && point.y > -40 && point.x < width + 40 && point.y < height + 40) {
        drawPlayerArrow(
          ctx,
          point.x,
          point.y,
          live.playerYaw,
          overlay.rotationInputActive ? overlay.rotationAngle : 0,
        )
        addHitTarget('player', 'player', point.x, point.y, 14)
        if (overlay.selection && overlay.selection.type === 'player') selectedPoint = point
      }
    }
    overlay.hitTargetCount = hitTargetCount

    drawCalibrationMarkers(ctx, map)

    if (overlay.selection) {
      const valid = updatePopupContent(overlay.selection)
      if (valid && selectedPoint) {
        positionPopup(selectedPoint)
      } else {
        hidePopup()
      }
    } else {
      hidePopup()
    }
  }
