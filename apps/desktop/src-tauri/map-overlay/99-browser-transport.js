// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

  // [99-browser-transport] Connects the Tampermonkey copy to Moongazer's local bridge.
  const BRIDGE_URL = "__MOONGAZER_BRIDGE_URL__"
  const BRIDGE_RETRY_MAX = 5000

  function startBrowserLiveConnection() {
    const WebSocketImpl =
      (typeof WebSocket !== 'undefined' && WebSocket) || pageWindow.WebSocket
    let socket = null
    let retry = 1000
    let retryTimer = null

    function reconnectLater() {
      if (retryTimer !== null) return
      retryTimer = setTimeout(() => {
        retryTimer = null
        connect()
      }, retry)
      retry = Math.min(retry * 2, BRIDGE_RETRY_MAX)
    }

    function connect() {
      let ws
      try {
        ws = new WebSocketImpl(BRIDGE_URL)
      } catch {
        // The address is unavailable; try again later.
        reconnectLater()
        return
      }
      socket = ws
      ws.onopen = () => {
        retry = 1000
        setConnection('等待连接...', 'connecting')
      }
      ws.onmessage = (event) => {
        if (socket !== ws) return
        let message
        try {
          message = JSON.parse(event.data)
        } catch {
          // A malformed frame is ignored; the next update replaces the state.
          return
        }
        receiveEmbeddedMap(message)
      }
      ws.onclose = () => {
        if (socket !== ws) return
        socket = null
        setConnection('未连接自动同步', 'error')
        reconnectLater()
      }
    }

    connect()
  }

  startBrowserLiveConnection()
