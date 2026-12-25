// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea
// Modified from userscripts/src/10-defaults.js of genshin-sniffer at commit 37feb14.
  // [10-defaults] 默认标定、地图编号映射和网页地图名称
  // 两个坐标变换：
  // 1) 游戏世界 (x, z) -> 网页地图坐标
  // 2) genshin-web-v4 地图坐标 -> HoYoLAB 官方地图 Leaflet lat/lng（由官方瓦片与 yuanshen 瓦片配准得到）
  // 网页地图 #2（提瓦特大陆）的默认标定；localStorage 中的新标定会覆盖它。
  const DEFAULT_WORLD_TO_OFFICIAL = {
    a11: -1.0007756105118533,
    a12: -0.00012203258925669314,
    b1: 2322.479679592937,
    a21: -0.002398990462186029,
    a22: -0.9985902161654386,
    b2: -744.9714548172706,
  }
  const DEFAULT_CALIBRATION_POINTS = [
    {
      lat: 462.6851017364097,
      lng: 507.6875,
      x: '1857.569',
      z: '-1257.094',
      entityLabel: '玩家',
    },
    {
      lat: 448.75,
      lng: 586.875,
      x: '1873.299',
      z: '-1339.465',
      entityLabel: '玩家',
    },
    {
      lat: 29.491315604518604,
      lng: 715.6875,
      x: '2291.464',
      z: '-1469.156',
      entityLabel: '玩家',
    },
    {
      lat: -249.36589243445633,
      lng: 565.9557487847997,
      x: '2569.866',
      z: '-1318.092',
      entityLabel: '玩家',
    },
    {
      lat: 75.1875,
      lng: -0.5625,
      x: '2245.795',
      z: '-751.343',
      entityLabel: '玩家',
    },
  ]
  // 网页地图 #7（渊下宫）的默认标定，来自浏览器中已应用的标定结果。
  const DEFAULT_ENKANOMIYA_WORLD_TO_OFFICIAL = {
    a11: -1.0015727473377243,
    a12: -0.0002202377224270191,
    b1: 269.90457339593206,
    a21: 0.0010897875413672792,
    a22: -0.9998201912139505,
    b2: 197.71965768643247,
  }
  const DEFAULT_ENKANOMIYA_CALIBRATION_POINTS = [
    { lat: 357.25, lng: -1382.875, x: '-87.486', z: '1580.948', entityLabel: '玩家' },
    { lat: 428.125, lng: -275.0625, x: '-159.484', z: '474.631', entityLabel: '玩家' },
    { lat: -303.9375, lng: 669, x: '572.749', z: '-469.969', entityLabel: '玩家' },
    { lat: -1255.6875, lng: -662.6875, x: '1523.544', z: '861.189', entityLabel: '玩家' },
    {
      lat: 1063.3924836746241,
      lng: 234.75529580910688,
      x: '-791.137',
      z: '-39.745',
      entityLabel: '玩家',
    },
  ]
  // 网页地图 #9（层岩巨渊）的默认标定，来自浏览器中已应用的标定结果。
  const DEFAULT_CHASM_WORLD_TO_OFFICIAL = {
    a11: -0.9992849129786956,
    a12: 0.001093597599701901,
    b1: 602.0858290253101,
    a21: 0.0014561306354123338,
    a22: -1.0084833326643379,
    b2: 549.0762644143979,
  }
  const DEFAULT_CHASM_CALIBRATION_POINTS = [
    { lat: -425.9375, lng: -348.1875, x: '1028.589', z: '892.694', entityLabel: '玩家' },
    {
      lat: 300.8196805045145,
      lng: -784.3083755206826,
      x: '303.484',
      z: '1321.867',
      entityLabel: '玩家',
    },
    {
      lat: 424.20981382156697,
      lng: 190.1731573020279,
      x: '177.213',
      z: '358.046',
      entityLabel: '玩家',
    },
    { lat: 97.125, lng: 240.75, x: '506.965', z: '304.449', entityLabel: '玩家' },
    { lat: -457.5, lng: -121.25, x: '1061.612', z: '665.643', entityLabel: '玩家' },
    {
      lat: 390.53385336755764,
      lng: -52.71802203555103,
      x: '212.281',
      z: '596.972',
      entityLabel: '玩家',
    },
  ]
  // 网页地图 #34（旧日之海）的默认标定，来自浏览器中已应用的标定结果。
  const DEFAULT_OLD_SEA_WORLD_TO_OFFICIAL = {
    a11: -0.9947847444886905,
    a12: -0.0009204068235112994,
    b1: 1437.9663305138492,
    a21: 0.017637801828348065,
    a22: -1.0086372131386387,
    b2: 4006.34654882081,
  }
  const DEFAULT_OLD_SEA_CALIBRATION_POINTS = [
    {
      lat: 44.42962378054199,
      lng: 515.8705457808464,
      x: '1397.618',
      z: '3485.026',
      entityLabel: '玩家',
    },
    {
      lat: -229.75,
      lng: -494.25,
      x: '1672.304',
      z: '4491.3',
      entityLabel: '玩家',
    },
    {
      lat: 104.00337009550822,
      lng: -7.300083949550299,
      x: '1337.253',
      z: '4002.661',
      entityLabel: '玩家',
    },
  ]
  // 网页地图 #36（远古圣山）的默认标定，来自浏览器中已应用的标定结果。
  const DEFAULT_SACRED_MOUNTAIN_WORLD_TO_OFFICIAL = {
    a11: -0.9976246903753757,
    a12: 0.0036191067821630396,
    b1: 224.9354117318259,
    a21: 0.0002101003091005138,
    a22: -0.9953192645990512,
    b2: -154.26019323869676,
  }
  const DEFAULT_SACRED_MOUNTAIN_CALIBRATION_POINTS = [
    {
      lat: -570.890667213921,
      lng: -184.0385668371532,
      x: '798.661',
      z: '29.983',
      entityLabel: '玩家',
    },
    { lat: 330.1875, lng: -248.1875, x: '-105.602', z: '94.402', entityLabel: '玩家' },
    { lat: 514.875, lng: 89.625, x: '-290.668', z: '-245.2', entityLabel: '玩家' },
    { lat: -149.25, lng: 26.875, x: '373.176', z: '-181.753', entityLabel: '玩家' },
  ]
  // 网页地图 #40（霜月）的默认标定，来自浏览器中已应用的标定结果。
  const DEFAULT_FROST_MOON_WORLD_TO_OFFICIAL = {
    a11: -0.5705297047811135,
    a12: -0.002944486384244216,
    b1: -355.39465684224376,
    a21: -0.0030384869404065373,
    a22: -0.5691383934351633,
    b2: 3978.2889548964285,
  }
  const DEFAULT_FROST_MOON_CALIBRATION_POINTS = [
    {
      lat: 541.5,
      lng: 5354.875,
      x: '-1559.954',
      z: '-2409.923',
      entityLabel: '玩家',
    },
    {
      lat: 253.375,
      lng: 4965,
      x: '-1057.016',
      z: '-1729.405',
      entityLabel: '玩家',
    },
    {
      lat: -119.125,
      lng: 5026.875,
      x: '-402.47',
      z: '-1842.703',
      entityLabel: '玩家',
    },
    {
      lat: -62.26595049226307,
      lng: 4967.957665092798,
      x: '-507.424',
      z: '-1734.286',
      entityLabel: '玩家',
    },
    {
      lat: -62.6875,
      lng: 4944.625,
      x: '-504.586',
      z: '-1693.764',
      entityLabel: '玩家',
    },
  ]
  // 游戏场景编号 -> HoYoLAB 网页地图编号。不同网页地图各有自己的坐标标定。
  const DEFAULT_WEB_MAP_ID = '2'
  const DEFAULT_MAP_CALIBRATIONS = {
    [DEFAULT_WEB_MAP_ID]: {
      worldToOfficial: DEFAULT_WORLD_TO_OFFICIAL,
      calibrationPoints: DEFAULT_CALIBRATION_POINTS,
    },
    '7': {
      worldToOfficial: DEFAULT_ENKANOMIYA_WORLD_TO_OFFICIAL,
      calibrationPoints: DEFAULT_ENKANOMIYA_CALIBRATION_POINTS,
    },
    '9': {
      worldToOfficial: DEFAULT_CHASM_WORLD_TO_OFFICIAL,
      calibrationPoints: DEFAULT_CHASM_CALIBRATION_POINTS,
    },
    '34': {
      worldToOfficial: DEFAULT_OLD_SEA_WORLD_TO_OFFICIAL,
      calibrationPoints: DEFAULT_OLD_SEA_CALIBRATION_POINTS,
    },
    '36': {
      worldToOfficial: DEFAULT_SACRED_MOUNTAIN_WORLD_TO_OFFICIAL,
      calibrationPoints: DEFAULT_SACRED_MOUNTAIN_CALIBRATION_POINTS,
    },
    '40': {
      worldToOfficial: DEFAULT_FROST_MOON_WORLD_TO_OFFICIAL,
      calibrationPoints: DEFAULT_FROST_MOON_CALIBRATION_POINTS,
    },
  }
  const SCENE_WEB_MAP_IDS = {
    3: '2',
    5: '7',
    6: '9',
    11: '34',
    101: '36',
    102: '40',
  }
  const GAME_SCENE_NAMES = {
    3: '提瓦特大陆',
    5: '渊下宫',
    6: '层岩巨渊',
    11: '旧日之海',
    101: '远古圣山',
    102: '霜月',
  }
  const WEB_MAP_NAMES = {
    2: '提瓦特大陆',
    7: '渊下宫',
    9: '层岩巨渊',
    34: '旧日之海',
    36: '远古圣山',
    40: '霜月',
  }
