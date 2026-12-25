// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea
// Modified from userscripts/src/95-live-transport.js of genshin-sniffer at commit 37feb14.
// [95-live-transport] In-app live-map bridge supplied by Moongazer.
  let embeddedEpoch = null
  let embeddedCursor = null
  let embeddedActive = false

  function applyEntityNamesPayload(data) {
    for (const key of [
      'monster',
      'animal',
      'collectible',
      'ore',
      'valuable',
      'chest',
      'chest_variant',
      'teleport',
      'gadget',
      'gadget_prefab',
      'monster_prefab',
      'animal_prefab',
      'npc',
      'avatar',
      'entity_aliases',
      'entity_kinds',
      'grouped',
    ]) {
      if (data[key] && typeof data[key] === 'object') entityNames[key] = data[key]
    }
    for (const entity of live.entities.values()) {
      if (entity.kind === 'monster') {
        entity.kind = withAnimalKind(entity.kind, entity.configId)
      } else if (entity.entityType === 4) {
        entity.kind = withGadgetKind('gadget', entity.configId)
      }
      delete entity._resolvedName
    }
    subcategoryOptionsCache.clear()
    invalidateEntityStatsCache()
    if (overlay) overlay.popupDirty = true
    entityNames.loaded = true
  }

  function receiveEmbeddedMap(message) {
    if (!message || typeof message !== 'object') return
    if (message.kind === 'names') {
      if (message.names && typeof message.names === 'object') {
        applyEntityNamesPayload(message.names)
        notifyUI()
        scheduleDraw()
      }
      return
    }
    if (message.kind === 'snapshot') {
      embeddedEpoch = typeof message.epoch === 'number' ? message.epoch : 0
      embeddedCursor = typeof message.cursor === 'number' ? message.cursor : 0
      embeddedActive = message.active === true
      applySnapshot(message)
      if (embeddedActive) {
        setConnection('已连接', 'online')
      } else {
        setConnection('未连接自动同步', 'error')
      }
      return
    }
    if (message.kind === 'status') {
      embeddedActive = message.active === true
      if (embeddedActive) {
        embeddedEpoch = typeof message.epoch === 'number' ? message.epoch : null
        embeddedCursor = typeof message.cursor === 'number' ? message.cursor : null
        setConnection('等待游戏数据...', 'connecting')
      } else {
        embeddedEpoch = null
        embeddedCursor = null
        resetLiveDataForEndpoint()
        setConnection('未连接自动同步', 'error')
      }
      return
    }
    if (message.kind === 'packets') {
      if (embeddedEpoch === null || message.epoch !== embeddedEpoch) return
      const cursor = typeof message.cursor === 'number' ? message.cursor : null
      if (cursor === null || (embeddedCursor !== null && cursor <= embeddedCursor)) return
      embeddedCursor = cursor
      applyPackets(message, embeddedEpoch)
      if (embeddedActive) setConnection('已连接', 'online')
    }
  }

  function startEmbeddedLiveConnection() {
    pageWindow.__moongazerTeyvatDeliver = receiveEmbeddedMap
    embeddedEpoch = null
    embeddedCursor = null
    embeddedActive = false
    resetLiveDataForEndpoint()
    setConnection('等待连接...', 'connecting')
  }
