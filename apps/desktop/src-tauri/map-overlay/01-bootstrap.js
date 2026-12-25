// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea
// Modified from userscripts/src/01-bootstrap.js of genshin-sniffer at commit 37feb14.
  // [01-bootstrap] 依赖加载、UI 通知和事件辅助
  'use strict'

  const pageWindow = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window
  const preactLib =
    (typeof globalThis !== 'undefined' && globalThis.preact) ||
    (typeof preact !== 'undefined' && preact) ||
    (typeof window !== 'undefined' && window.preact) ||
    pageWindow.preact
  const preactHooksLib =
    (typeof globalThis !== 'undefined' && globalThis.preactHooks) ||
    (typeof window !== 'undefined' && window.preactHooks) ||
    (typeof preactHooks !== 'undefined' && preactHooks) ||
    pageWindow.preactHooks
  const htmLib =
    (typeof globalThis !== 'undefined' && globalThis.htm) ||
    (typeof htm !== 'undefined' && htm) ||
    (typeof window !== 'undefined' && window.htm) ||
    pageWindow.htm
  if (!preactLib || !preactHooksLib || !htmLib) {
    console.error('gi-live-map: 加载 Preact / htm 依赖失败')
    return
  }
  const { h, render, Fragment } = preactLib
  const { useState, useEffect, useRef } = preactHooksLib
  const html = htmLib.bind(h)

  const uiListeners = new Set()
  let uiNotifyScheduled = false

  function notifyUI() {
    if (!uiListeners.size || uiNotifyScheduled) return
    uiNotifyScheduled = true
    Promise.resolve().then(() => {
      uiNotifyScheduled = false
      for (const listener of uiListeners) listener()
    })
  }

  function useUiTick() {
    const [, setTick] = useState(0)
    useEffect(() => {
      const listener = () => setTick((count) => count + 1)
      uiListeners.add(listener)
      return () => uiListeners.delete(listener)
    }, [])
  }

  function stopUiEvent(event) {
    event.stopPropagation()
  }

  function actionHandler(callback) {
    return (event) => {
      event.preventDefault()
      event.stopPropagation()
      callback()
    }
  }
