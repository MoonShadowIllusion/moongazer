// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea
// Modified from userscripts/src/50-protocol.js of genshin-sniffer at commit 37feb14.
  // [50-protocol] 实时协议的轻量解码子集、名称解析与筛选判断
  // ---------------- packet decode subset (mirrors genshin-web-v4/src/live/decode.ts) ----------------

  const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
  const asRecord = (value) => (isRecord(value) ? value : null)

  function toNumber(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
    if (typeof value === 'string' && value.trim() !== '') {
      const parsed = Number(value)
      return Number.isFinite(parsed) ? parsed : undefined
    }
    return undefined
  }

  function toId(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
    return null
  }

  function toScalar(value) {
    if (typeof value === 'number' && Number.isFinite(value)) return value
    if (typeof value === 'string' && value.trim() !== '') return value.trim()
    return null
  }

  function parseVector(value) {
    // Named decimal fields come from schema decoding; numeric-key fields and
    // 0x-prefixed fixed32 hex come from the wire fallback decoder (Rust).
    return parseLooseVector(value)
  }

  const isZeroVector = (pos) => pos.x === 0 && pos.y === 0 && pos.z === 0

  function parseLooseFloat(value) {
    if (typeof value === 'string' && /^0x[0-9a-fA-F]{8}$/.test(value)) {
      const bytes = new Uint8Array(4)
      for (let i = 0; i < 4; i += 1) {
        bytes[i] = parseInt(value.slice(2 + i * 2, 4 + i * 2), 16)
      }
      return new DataView(bytes.buffer).getFloat32(0, true)
    }
    return toNumber(value)
  }

  function parseLooseVector(value) {
    const source = asRecord(value)
    if (!source) return null
    const x = parseLooseFloat(source.x ?? source['1'])
    const y = parseLooseFloat(source.y ?? source['2'])
    const z = parseLooseFloat(source.z ?? source['3'])
    if (x === undefined && y === undefined && z === undefined) return null
    return { x: x ?? 0, y: y ?? 0, z: z ?? 0 }
  }

  function toSignedInt64(value) {
    if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
      try {
        const integer = BigInt(value.trim())
        if (integer > 0x7fffffffffffffffn && integer <= 0xffffffffffffffffn) {
          return Number(integer - 0x10000000000000000n)
        }
      } catch {
        // fall through to regular number parsing
      }
    }
    return toNumber(value)
  }

  function parseFixedVector(value) {
    const source = asRecord(value)
    if (!source) return null
    const x = toSignedInt64(source.x ?? source['1'])
    const y = toSignedInt64(source.y ?? source['2'])
    const z = toSignedInt64(source.z ?? source['3'])
    if (x === undefined && y === undefined && z === undefined) return null
    return { x: x ?? 0, y: y ?? 0, z: z ?? 0 }
  }

  function pickEntityPosition(entity) {
    const motion = asRecord(entity.motion_info ?? entity['4'])
    const motionPos = parseVector(motion?.pos ?? motion?.['1'])
    if (motionPos && !isZeroVector(motionPos)) return motionPos

    const fixed = asRecord(entity.fixed_position ?? entity['25'])
    const fixedPos = parseFixedVector(fixed?.pos ?? fixed?.['2'])
    if (fixedPos) {
      const scaled = { x: fixedPos.x / 1000, y: fixedPos.y / 1000, z: fixedPos.z / 1000 }
      if (!isZeroVector(scaled)) return scaled
    }

    const authority = asRecord(entity.authority_info ?? entity['21'])
    const authorityPos = parseVector(authority?.pos ?? authority?.['4'])
    if (authorityPos && !isZeroVector(authorityPos)) return authorityPos

    return (
      motionPos ??
      (fixedPos ? { x: fixedPos.x / 1000, y: fixedPos.y / 1000, z: fixedPos.z / 1000 } : null)
    )
  }

  function pickEntityRotation(entity) {
    const motion = asRecord(entity.motion_info ?? entity['4'])
    const motionRot = parseVector(motion?.rot ?? motion?.['2'])
    if (motionRot) return motionRot

    const fixed = asRecord(entity.fixed_position ?? entity['25'])
    const fixedRot = parseFixedVector(fixed?.rot ?? fixed?.['3'])
    if (fixedRot) {
      return { x: fixedRot.x / 1000, y: fixedRot.y / 1000, z: fixedRot.z / 1000 }
    }

    const authority = asRecord(entity.authority_info ?? entity['21'])
    const authorityRot = parseVector(authority?.rot ?? authority?.['8'])
    if (authorityRot) return authorityRot

    return null
  }

  const ENTITY_TYPE_NAMES = {
    PROT_ENTITY_AVATAR: 1,
    PROT_ENTITY_MONSTER: 2,
    PROT_ENTITY_NPC: 3,
    PROT_ENTITY_GADGET: 4,
  }

  function normalizeEntityType(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0
    if (typeof value === 'string') {
      const trimmed = value.trim()
      if (!trimmed) return 0
      const numeric = Number(trimmed)
      if (Number.isFinite(numeric)) return numeric
      // Rust's prost-reflect decoder emits enum variant names by default.
      return ENTITY_TYPE_NAMES[trimmed.toUpperCase()] ?? 0
    }
    return 0
  }

  function kindFromEntityType(entityType) {
    switch (normalizeEntityType(entityType)) {
      case 1:
        return 'avatar'
      case 2:
        return 'monster'
      case 3:
        return 'npc'
      case 4:
        return 'gadget'
      default:
        return 'other'
    }
  }

  function withAnimalKind(kind, configId) {
    if (kind !== 'monster' || configId === null || configId === undefined) return kind
    const key = String(configId)
    const inAnimalNames =
      entityNames.animal && Object.prototype.hasOwnProperty.call(entityNames.animal, key)
    const inAnimalPrefabs =
      entityNames.animal_prefab &&
      Object.prototype.hasOwnProperty.call(entityNames.animal_prefab, key)
    return inAnimalNames || inAnimalPrefabs ? 'animal' : kind
  }

  function withGadgetKind(kind, configId) {
    if (kind !== 'gadget') return kind
    if (configId === null || configId === undefined) return 'environment'
    const key = String(configId)
    const manualKind = entityNames.entity_kinds?.[key]
    if (typeof manualKind === 'string' && manualKind) return manualKind
    if (entityNames.chest && Object.prototype.hasOwnProperty.call(entityNames.chest, key)) {
      return 'chest'
    }
    if (entityNames.ore && Object.prototype.hasOwnProperty.call(entityNames.ore, key)) {
      return 'ore'
    }
    if (
      entityNames.valuable &&
      Object.prototype.hasOwnProperty.call(entityNames.valuable, key)
    ) {
      return 'valuable'
    }
    // SceneObj_Env* prefabs are scenery props even when a readable board or
    // note has a localized gadget name (for example 查看降魔印).
    const prefab = entityNames.gadget_prefab?.[key]
    if (typeof prefab === 'string' && prefab.startsWith('SceneObj_Env')) {
      return 'environment'
    }
    // PROT_ENTITY_GADGET also covers scenery, triggers and effects. Keep
    // localized gadgets/collectibles, and treat other internal-only ids as
    // environment props rather than collectibles.
    for (const table of ['gadget', 'collectible', 'teleport']) {
      if (entityNames[table] && Object.prototype.hasOwnProperty.call(entityNames[table], key)) {
        return 'gadget'
      }
    }
    return 'environment'
  }

  function parseSceneEntity(raw, updatedAt) {
    const entity = asRecord(raw)
    if (!entity) return null
    const id = toId(entity.entity_id ?? entity['2'])
    if (!id) return null

    const entityType = normalizeEntityType(entity.entity_type ?? entity['1'])
    let kind = kindFromEntityType(entityType)
    const gadget = asRecord(entity.gadget ?? entity['13'])
    const monster = asRecord(entity.monster ?? entity['11'])
    const npc = asRecord(entity.npc ?? entity['12'])
    const avatar = asRecord(entity.avatar ?? entity['10'])

    let configId = null
    let groupId = null
    let groupConfigId = null
    switch (kind) {
      case 'gadget':
        configId = toScalar(gadget?.gadget_id ?? gadget?.['1'])
        groupId = toScalar(gadget?.group_id ?? gadget?.['2'])
        groupConfigId = toScalar(gadget?.config_id ?? gadget?.['3'])
        break
      case 'monster':
        configId = toScalar(monster?.monster_id ?? monster?.['1'])
        groupId = toScalar(monster?.group_id ?? monster?.['2'])
        groupConfigId = toScalar(monster?.config_id ?? monster?.['3'])
        break
      case 'npc':
        configId = toScalar(npc?.npc_id ?? npc?.['1'])
        groupId = toScalar(npc?.group_id ?? npc?.['5'])
        groupConfigId = toScalar(npc?.config_id ?? npc?.['6'])
        break
      case 'avatar':
        configId = toScalar(avatar?.avatar_id ?? avatar?.['2'])
        break
    }

    return {
      id,
      entityType,
      kind: withGadgetKind(withAnimalKind(kind, configId), configId),
      avatarUid: kind === 'avatar' ? toId(avatar?.uid ?? avatar?.['1']) : null,
      configId,
      groupId,
      groupConfigId,
      name: typeof (entity.name ?? entity['3']) === 'string' ? (entity.name ?? entity['3']).trim() : '',
      pos: pickEntityPosition(entity),
      rot: pickEntityRotation(entity),
      gadget: kind === 'gadget' ? gadget : null,
      updatedAt,
    }
  }

  function lookupEntityNameById(kind, id) {
    if (id === null || id === undefined) return ''
    const key = String(id)
    if (kind === 'monster') return entityNames.monster[key] || ''
    if (kind === 'animal') return entityNames.animal?.[key] || ''
    if (kind === 'chest') return entityNames.chest?.[key] || ''
    if (kind === 'ore') {
      return entityNames.ore?.[key] || entityNames.collectible?.[key] || entityNames.gadget?.[key] || ''
    }
    if (kind === 'valuable') {
      return entityNames.valuable?.[key] || entityNames.collectible?.[key] || entityNames.gadget?.[key] || ''
    }
    if (kind === 'gadget' || kind === 'environment' || kind === 'prop' || kind === 'puzzle') {
      const teleport = entityNames.teleport[key]
      const valuable = entityNames.valuable?.[key]
      const chest = entityNames.chest[key]
      const collectible = entityNames.collectible[key]
      const gadget = entityNames.gadget[key]
      return teleport || valuable || chest || collectible || gadget || ''
    }
    if (kind === 'npc') return entityNames.npc?.[key] || ''
    if (kind === 'avatar') return entityNames.avatar?.[key] || ''
    return ''
  }

  function resolveEntityName(entity) {
    if (!entity) return ''
    // 绘制热路径：按实体缓存名称，名称表刷新时在 applyEntityNamesPayload 中统一失效。
    if (typeof entity._resolvedName === 'string') return entity._resolvedName
    const resolvedName = resolveEntityNameUncached(entity)
    entity._resolvedName = resolvedName
    return resolvedName
  }

  function resolveEntityNameUncached(entity) {
    const lookupIds = []
    if (entity.configId !== null && entity.configId !== undefined) {
      lookupIds.push(String(entity.configId))
    }
    if (entity.groupConfigId !== null && entity.groupConfigId !== undefined) {
      lookupIds.push(String(entity.groupConfigId))
    }
    if (entity.groupId !== null && entity.groupId !== undefined) {
      for (const id of lookupIds) {
        const groupName = entityNames.grouped[`${entity.groupId}:${id}`]
        if (groupName) return groupName
      }
    }
    for (const id of lookupIds) {
      const manualName = entityNames.entity_aliases?.[id]
      if (typeof manualName === 'string' && manualName) return manualName
    }
    if (entity.configId !== null && entity.configId !== undefined) {
      const id = String(entity.configId)
      const name = lookupEntityNameById(entity.kind, id)
      if (name) {
        if ((entity.kind === 'gadget' || entity.kind === 'chest') && entityNames.chest[id]) {
          const state = toNumber(entity.gadget?.gadget_state ?? entity.gadget?.['5'])
          const suffix = CHEST_STATE_LABELS[state]
          return suffix ? `${name}（${suffix}）` : name
        }
        return name
      }
      if (
        entity.kind === 'gadget' ||
        entity.kind === 'environment' ||
        entity.kind === 'prop' ||
        entity.kind === 'puzzle' ||
        entity.kind === 'chest' ||
        entity.kind === 'ore' ||
        entity.kind === 'valuable'
      ) {
        const prefab = entityNames.gadget_prefab[id]
        if (prefab) return prefab
      }
      if (entity.kind === 'monster') {
        const prefab = entityNames.monster_prefab[id]
        if (prefab) return prefab
      }
      if (entity.kind === 'animal') {
        const prefab = entityNames.animal_prefab[id]
        if (prefab) return prefab
      }
    }
    return entity.name || ''
  }

  // 子分类选项来自名称表或角色身份；名称表刷新时在 applyEntityNamesPayload 中清空。
  const subcategoryOptionsCache = new Map()

  function subcategoryOptions(kind) {
    if (subcategoryOptionsCache.has(kind)) return subcategoryOptionsCache.get(kind)
    let options = []
    if (kind === 'avatar') {
      options = [AVATAR_FILTER_PLAYER, AVATAR_FILTER_TEAMMATE]
    } else if (kind === 'chest') {
      const values = new Set(Object.values(entityNames.chest || {}))
      const ordered = CHEST_TYPE_ORDER.filter((name) => values.has(name))
      const rest = [...values]
        .filter((name) => !CHEST_TYPE_ORDER.includes(name))
        .sort((a, b) => a.localeCompare(b, 'zh-CN'))
      options = [...ordered, ...rest]
    } else if (kind === 'ore') {
      const values = new Set(Object.values(entityNames.ore || {}))
      options = [...values].sort((a, b) => a.localeCompare(b, 'zh-CN'))
    } else if (kind === 'valuable') {
      const values = new Set(Object.values(entityNames.valuable || {}))
      options = [...values].sort((a, b) => a.localeCompare(b, 'zh-CN'))
    }
    subcategoryOptionsCache.set(kind, options)
    return options
  }

  function getEntitySubcategory(kind, entity) {
    if (!entity) return ''
    if (kind === 'avatar') {
      return isLocalAvatar(entity) ? AVATAR_FILTER_PLAYER : AVATAR_FILTER_TEAMMATE
    }
    if (entity.configId === null || entity.configId === undefined) return ''
    const key = String(entity.configId)
    if (kind === 'chest') return entityNames.chest?.[key] || ''
    if (kind === 'ore') return entityNames.ore?.[key] || ''
    if (kind === 'valuable') return entityNames.valuable?.[key] || ''
    return ''
  }

  function isSubFilterEnabled(kind, subKey) {
    return entitySubFilters[kind]?.[subKey] !== false
  }

  function setSubFilter(kind, subKey, enabled) {
    if (!entitySubFilters[kind]) entitySubFilters[kind] = {}
    entitySubFilters[kind][subKey] = !!enabled
    invalidateEntityStatsCache()
  }

  function isEntityVisibleByFilter(entity) {
    if (!entity) return false
    if (!entityFilters[entity.kind]) return false
    if (!SUB_FILTER_KINDS.has(entity.kind)) return true
    const sub = getEntitySubcategory(entity.kind, entity)
    return !sub || isSubFilterEnabled(entity.kind, sub)
  }

  function isPlayerMarkerVisibleByFilter() {
    return !!entityFilters.avatar && isSubFilterEnabled('avatar', AVATAR_FILTER_PLAYER)
  }

  function parseAppearEntities(body, updatedAt) {
    const source = asRecord(body)
    if (!source) return []
    const rawList = source.entity_list ?? source['7']
    const entries = Array.isArray(rawList) ? rawList : rawList ? [rawList] : []
    const entities = []
    for (const entry of entries) {
      const entity = parseSceneEntity(entry, updatedAt)
      if (entity) entities.push(entity)
    }
    return entities
  }

  function decodePackedVarints(value) {
    if (typeof value !== 'string' || !/^0x(?:[0-9a-fA-F]{2})+$/.test(value)) return null
    const ids = []
    let current = 0
    let shift = 0
    for (let i = 2; i < value.length; i += 2) {
      const byte = parseInt(value.slice(i, i + 2), 16)
      current += (byte & 0x7f) * 2 ** shift
      if (current > 0xffffffff) return null
      if (byte & 0x80) {
        shift += 7
        if (shift > 28) return null
      } else {
        ids.push(current)
        current = 0
        shift = 0
      }
    }
    return shift === 0 ? ids : null
  }

  function parseDisappearIds(body) {
    const source = asRecord(body)
    if (!source) return []
    const rawList = source.entity_id_list ?? source['11']
    const entries = Array.isArray(rawList) ? rawList : rawList !== undefined ? [rawList] : []
    const ids = []
    for (const entry of entries) {
      const packed = decodePackedVarints(entry)
      if (packed) {
        for (const value of packed) {
          const packedId = toId(value)
          if (packedId) ids.push(packedId)
        }
        continue
      }
      const id = toId(entry)
      if (id) ids.push(id)
    }
    return ids
  }

  function parseQueryPath(body) {
    const source = asRecord(body)
    if (!source) return { sceneId: null, sourcePos: null }
    return {
      sceneId: toId(source.scene_id ?? source['4']),
      sourcePos: parseVector(source.source_pos ?? source['8']),
    }
  }

  function parseTeleportScene(body, fallbackField) {
    const source = asRecord(body)
    if (!source) return null
    return toId(source.scene_id ?? (fallbackField ? source[fallbackField] : undefined))
  }

  function toRecordList(value) {
    const entries = Array.isArray(value) ? value : value ? [value] : []
    const result = []
    for (const entry of entries) {
      const record = asRecord(entry)
      if (record) result.push(record)
    }
    return result
  }

  function parseMotionWrapper(wrapper) {
    const source = asRecord(wrapper)
    if (!source) return null
    const motion = asRecord(source.motion ?? source['4'])
    if (!motion) return null
    const entityId = toId(motion.entity_id ?? motion['1'])
    if (!entityId) return null
    const motionInfo = asRecord(motion.motion_info ?? motion['2'])
    const pos = parseLooseVector(motionInfo?.pos ?? motionInfo?.['1'])
    const rot = parseLooseVector(motionInfo?.rot ?? motionInfo?.['2'])
    return { entityId, pos, rot }
  }

  function parseEntityMotion(body) {
    const source = asRecord(body)
    if (!source) return []
    const groups = toRecordList(source.group_list ?? source['10'])
    const updates = []
    for (const group of groups) {
      const payload = asRecord(group.payload ?? group['1'])
      if (!payload) continue
      const update = parseMotionWrapper(payload.move ?? payload['11'])
      if (update) updates.push(update)
    }
    return updates
  }

  function parseServerMotion(body) {
    const source = asRecord(body)
    if (!source) return []
    const wrappers = toRecordList(source.motions ?? source['11'])
    const updates = []
    for (const wrapper of wrappers) {
      const update = parseMotionWrapper(wrapper)
      if (update) updates.push(update)
    }
    return updates
  }

  function packetCommand(packet) {
    if (typeof packet.cmd === 'string' && packet.cmd.trim()) {
      const cmd = packet.cmd.trim().toLowerCase()
      return cmd.startsWith('0x') ? cmd : `0x${cmd}`
    }
    const value = toNumber(packet.cmd_dec ?? packet.cmd)
    return value === undefined ? '' : `0x${Math.trunc(value).toString(16)}`
  }
