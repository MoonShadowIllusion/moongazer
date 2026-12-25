// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea
// Modified from userscripts/src/20-runtime-state.js of genshin-sniffer at commit 37feb14.
  // [20-runtime-state] 坐标变换与界面筛选的运行时状态
  const CONFIG = {
    mapTransform: {
      origin_x: 0,
      origin_z: 0,
      scale: 1.303585,
      rotation_deg: -90.7113,
      flip_x: true,
      offset_x: 4088.31,
      offset_y: 6045.85,
    },
    // mapX = a11 * lng + a12 * lat + bx
    // mapY = a21 * lng + a22 * lat + by
    officialToMap: {
      a11: 1.3343004054300298,
      a12: 0.0007658755466470879,
      bx: 5097.737444196428,
      a21: -0.0004583864795897341,
      a22: 1.3339644451530637,
      by: 3049.6334635416647,
    },
    // 标定得到的直接映射（优先于 mapTransform + officialToMap）
    // lat = a11 * worldX + a12 * worldZ + b1
    // lng = a21 * worldX + a22 * worldZ + b2
    worldToOfficial: { ...DEFAULT_WORLD_TO_OFFICIAL },
  }

  const calibration = {
    points: [],
    pickIndex: null,
    pickEntityIndex: null,
    open: false,
    message: '',
    error: '',
  }
  const mapCalibrations = {}
  let activeWebMapId = DEFAULT_WEB_MAP_ID
  let lastObservedSceneId = null
  const apiSettings = {
    open: false,
  }
  let rotateWithHeadingEnabled = false
  let autoSwitchWebMapEnabled = true
  let hideWebMapUiEnabled = false
  const WEB_MAP_UI_HIDE_LEGACY_ROOT_CLASS = 'gi-live-hide-web-map-ui'
  const WEB_MAP_UI_HIDE_SIBLING_CLASS = 'gi-live-hide-web-map-ui-sibling'
  const WEB_MAP_UI_HIDE_STYLE_ID = 'gi-live-hide-web-map-ui-style'
  // 同辈中的第一个节点是地图容器，脚本 HUD 挂载在它内部；隐藏其余同辈即可
  // 保留地图及标记/弹窗，同时连同站点之后新增的操作组件一并隐藏。
  const WEB_MAP_UI_HIDE_ANCHOR_SELECTOR = '#root > div.mhy-map-container > div.mhy-game-gis > div'
  const WEB_MAP_UI_HIDE_CSS = `.${WEB_MAP_UI_HIDE_SIBLING_CLASS} {\n  display: none !important;\n}\n`

  const ENTITY_FILTER_KINDS = [
    'avatar',
    'chest',
    'valuable',
    'ore',
    'gadget',
    'prop',
    'environment',
    'puzzle',
    'monster',
    'animal',
    'npc',
    'other',
  ]
  const AVATAR_FILTER_PLAYER = '玩家'
  const AVATAR_FILTER_TEAMMATE = '队友'
  const SUB_FILTER_KINDS = new Set(['avatar', 'chest', 'ore', 'valuable'])
  const CHEST_TYPE_ORDER = ['普通的宝箱', '精致的宝箱', '珍贵的宝箱', '华丽的宝箱', '奇馈宝箱', '其他宝箱']
  const entityFilters = {
    monster: true,
    animal: true,
    npc: true,
    chest: true,
    ore: true,
    valuable: true,
    gadget: true,
    prop: true,
    environment: true,
    puzzle: true,
    other: true,
    avatar: true,
  }
  const entitySubFilters = {}
  let filterPopoverOpen = false
  let followPopoverOpen = false
  let activeSubKind = null
