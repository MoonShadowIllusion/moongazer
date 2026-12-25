// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea
// Modified from userscripts/src/98-leaflet-hook.js of genshin-sniffer at commit 37feb14.
  // [98-leaflet-hook] 捕获官网 Leaflet 全局对象并启动实时配置加载
  // ---------------- capture the official Leaflet map ----------------

  function hookLeaflet(L) {
    if (!L || !L.Map || !L.Map.prototype || L.Map.prototype.__giLiveMapHooked) return
    const proto = L.Map.prototype
    const originalInitialize = proto.initialize
    if (typeof originalInitialize !== 'function') return
    proto.initialize = function (...args) {
      const result = originalInitialize.apply(this, args)
      try {
        const container = args[0]
        const isMain =
          container && container.classList && container.classList.contains('mhy-map')
        // 主地图每次初始化都要尝试接管（attachMap 会跳过同一个实例）。
        // 切图时站点先创建新地图、后触发 hashchange 的情况很常见，不能因为
        // officialMap 仍指向已销毁的旧实例就错过新地图。
        if (isMain || !officialMap) {
          const map = this
          setTimeout(() => attachMap(map), 0)
        }
      } catch {
        // ignore
      }
      return result
    }
    proto.__giLiveMapHooked = true
    tryHookLeaflet()
  }

  let LValue
  let hookScheduled = false
  function tryHookLeaflet() {
    if (LValue) {
      try {
        hookLeaflet(LValue)
      } catch {
        // ignore
      }
    }
  }

  try {
    const existing = Object.getOwnPropertyDescriptor(pageWindow, 'L')
    if (existing && 'value' in existing && existing.value) LValue = existing.value
    Object.defineProperty(pageWindow, 'L', {
      configurable: true,
      enumerable: true,
      get() {
        return LValue
      },
      set(value) {
        LValue = value
        if (!hookScheduled) {
          hookScheduled = true
          queueMicrotask(() => {
            hookScheduled = false
            tryHookLeaflet()
          })
        }
      },
    })
  } catch {
    // window.L is not redefinable; fall back to polling below
  }

  setInterval(() => {
    syncWebMapUiHiding()
    tryHookLeaflet()
    try {
      handleWebMapRouteChange()
    } catch {
      // ignore routing failures; the next site map attach also synchronizes the calibration
    }
  }, 500)

  try {
    pageWindow.addEventListener('hashchange', handleWebMapRouteChange)
    pageWindow.addEventListener('popstate', handleWebMapRouteChange)
  } catch {
    // ignore listener failures
  }

  startEmbeddedLiveConnection()
