// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea
// Modified from userscripts/src/75-ui-components.js of genshin-sniffer at commit 37feb14.
  // [75-ui-components] Preact/htm 界面组件（HUD、筛选、标定、接口设置和弹窗）
  function AllCheckbox({ checked, indeterminate, onChange }) {
    const ref = useRef(null)
    useEffect(() => {
      if (ref.current) ref.current.indeterminate = !!indeterminate
    }, [indeterminate])
    return html`<input
      type="checkbox"
      class="gi-live-checkbox"
      ref=${ref}
      checked=${checked}
      onChange=${onChange}
    />`
  }

  function FilterControl() {
    const open = filterPopoverOpen
    const activeKind = activeSubKind
    const options = open && activeKind ? subcategoryOptions(activeKind) : []
    const enabledCount = open && activeKind
      ? options.filter((opt) => isSubFilterEnabled(activeKind, opt)).length
      : 0
    const toggleOpen = (event) => {
      event.preventDefault()
      event.stopPropagation()
      if (filterPopoverOpen) {
        closeFilterPopover()
      } else {
        closeFollowPopover()
        filterPopoverOpen = true
        notifyUI()
      }
    }
    const toggleKind = (kind) => {
      activeSubKind = activeSubKind === kind ? null : kind
      notifyUI()
    }
    return html`
      <div
        class="gi-live-filters"
        onPointerDown=${stopUiEvent}
        onMouseDown=${stopUiEvent}
        onClick=${stopUiEvent}
        onDblClick=${stopUiEvent}
        onWheel=${stopUiEvent}
        onContextMenu=${stopUiEvent}
      >
        <button type="button" class="gi-live-filter-toggle" onClick=${toggleOpen}>
          <span>筛选</span>
          <span class="gi-live-filter-arrow">${open ? '▴' : '▾'}</span>
        </button>
        ${open &&
        html`
          <div
            class="gi-live-filter-popover"
            onPointerDown=${stopUiEvent}
            onMouseDown=${stopUiEvent}
            onClick=${stopUiEvent}
            onDblClick=${stopUiEvent}
            onWheel=${stopUiEvent}
            onContextMenu=${stopUiEvent}
          >
            <div class="gi-live-filter-header">
              <span class="gi-live-filter-title">筛选</span>
              <button
                type="button"
                class="gi-live-filter-close"
                title="关闭筛选"
                onClick=${actionHandler(closeFilterPopover)}
              >
                ×
              </button>
            </div>
            <div class="gi-live-filter-grid">
              ${ENTITY_FILTER_KINDS.map((kind) => {
                const color = KIND_COLORS[kind] || KIND_COLORS.other
                const checked = entityFilters[kind] !== false
                return html`
                  <span class="gi-live-filter-item" key=${kind}>
                    <label>
                      <input
                        type="checkbox"
                        class="gi-live-checkbox"
                        checked=${checked}
                        onChange=${(event) => {
                          const next = event.target.checked
                          entityFilters[kind] = next
                          invalidateEntityStatsCache()
                          if (next && SUB_FILTER_KINDS.has(kind)) {
                            const opts = subcategoryOptions(kind)
                            if (
                              opts.length &&
                              opts.every((opt) => !isSubFilterEnabled(kind, opt))
                            ) {
                              for (const opt of opts) setSubFilter(kind, opt, true)
                            }
                          }
                          saveConfig()
                          scheduleDraw()
                          notifyUI()
                        }}
                      />
                      <span
                        class="gi-live-swatch"
                        style=${{ background: checked ? color : '#64748b' }}
                      ></span>
                      <span>${KIND_LABELS[kind] || kind}</span>
                    </label>
                    ${SUB_FILTER_KINDS.has(kind) &&
                    html`
                      <button
                        type="button"
                        class=${`gi-live-filter-trigger${activeKind === kind ? ' active' : ''}`}
                        title=${`筛选${KIND_LABELS[kind] || kind}类型`}
                        onClick=${actionHandler(() => toggleKind(kind))}
                      >
                        ${activeKind === kind ? '▾' : '▸'}
                      </button>
                    `}
                  </span>
                `
              })}
            </div>
            ${activeKind &&
            html`
              <div class="gi-live-submenu">
                <div class="gi-live-submenu-header">
                  <span class="gi-live-submenu-title">
                    ${KIND_LABELS[activeKind] || activeKind}类型
                  </span>
                  <label class="gi-live-submenu-all">
                    <${AllCheckbox}
                      checked=${options.length > 0 && enabledCount === options.length}
                      indeterminate=${enabledCount > 0 && enabledCount < options.length}
                      onChange=${(event) => {
                        const next = event.target.checked
                        for (const opt of options) setSubFilter(activeKind, opt, next)
                        entityFilters[activeKind] = next
                        invalidateEntityStatsCache()
                        saveConfig()
                        scheduleDraw()
                        notifyUI()
                      }}
                    />
                    <span>全选</span>
                  </label>
                </div>
                ${options.length === 0
                  ? html`<div class="gi-live-submenu-empty">名称数据加载中…</div>`
                  : html`
                      <div class="gi-live-submenu-list">
                        ${options.map(
                          (opt) => html`
                            <label class="gi-live-submenu-option" key=${opt}>
                              <input
                                type="checkbox"
                                class="gi-live-checkbox"
                                checked=${isSubFilterEnabled(activeKind, opt)}
                                onChange=${(event) => {
                                  const checked = event.target.checked
                                  setSubFilter(activeKind, opt, checked)
                                  if (checked) {
                                    entityFilters[activeKind] = true
                                    invalidateEntityStatsCache()
                                  } else if (
                                    options.every(
                                      (item) => !isSubFilterEnabled(activeKind, item),
                                    )
                                  ) {
                                    entityFilters[activeKind] = false
                                    invalidateEntityStatsCache()
                                  }
                                  saveConfig()
                                  scheduleDraw()
                                  notifyUI()
                                }}
                              />
                              <span>${opt}</span>
                            </label>
                          `,
                        )}
                      </div>
                    `}
              </div>
            `}
          </div>
        `}
      </div>
    `
  }

  function FollowControl() {
    const open = followPopoverOpen
    const toggleOpen = (event) => {
      event.preventDefault()
      event.stopPropagation()
      toggleFollowPopover()
    }
    return html`
      <div
        class="gi-live-follow"
        onPointerDown=${stopUiEvent}
        onMouseDown=${stopUiEvent}
        onClick=${stopUiEvent}
        onDblClick=${stopUiEvent}
        onWheel=${stopUiEvent}
        onContextMenu=${stopUiEvent}
      >
        <button
          type="button"
          class=${`gi-live-follow-toggle${
            followPlayerEnabled ? ' active' : rotateWithHeadingEnabled ? ' pending' : ''
          }`}
          title="跟随玩家与朝向旋转设置"
          aria-expanded=${open ? 'true' : 'false'}
          onClick=${toggleOpen}
        >
          <span>${followPlayerEnabled ? '跟随中' : '跟随'}</span>
          <span class="gi-live-follow-arrow">${open ? '▴' : '▾'}</span>
        </button>
        ${open &&
        html`
          <div
            class="gi-live-follow-popover"
            onPointerDown=${stopUiEvent}
            onMouseDown=${stopUiEvent}
            onClick=${stopUiEvent}
            onDblClick=${stopUiEvent}
            onWheel=${stopUiEvent}
            onContextMenu=${stopUiEvent}
          >
            <div class="gi-live-follow-header">
              <span class="gi-live-follow-title">跟随</span>
              <button
                type="button"
                class="gi-live-follow-close"
                title="关闭跟随设置"
                onClick=${actionHandler(closeFollowPopover)}
              >
                ×
              </button>
            </div>
            <div class="gi-live-follow-options">
              <label class="gi-live-follow-option">
                <input
                  type="checkbox"
                  class="gi-live-checkbox"
                  checked=${followPlayerEnabled}
                  onChange=${(event) => setFollowPlayer(event.target.checked)}
                />
                <span>跟随玩家</span>
              </label>
              <label
                class="gi-live-follow-option"
                title="跟随玩家时，地图随角色朝向旋转，使角色面朝屏幕上方"
              >
                <input
                  type="checkbox"
                  class="gi-live-checkbox"
                  checked=${rotateWithHeadingEnabled}
                  onChange=${(event) => setRotateWithHeading(event.target.checked)}
                />
                <span>随朝向旋转</span>
              </label>
            </div>
          </div>
        `}
      </div>
    `
  }

  function ConnectionStatusControl() {
    const [connectionInfoOpen, setConnectionInfoOpen] = useState(false)
    const { text: entityText } = getEntityStats()
    const infoText = `游戏场景 ${formatGameSceneLabel(live.sceneId)} · 实体 ${entityText}`
    const playerParts = []
    if (live.playerNickname) playerParts.push(live.playerNickname)
    if (live.playerUid) playerParts.push(`UID ${live.playerUid}`)
    const playerText = playerParts.length ? `玩家 ${playerParts.join(' · ')}` : ''
    const detailTitle = [playerText, infoText, connectionText].filter(Boolean).join(' · ')
    const statusText =
      connectionState === 'online'
        ? '已连接'
        : connectionState === 'connecting'
          ? '连接中'
          : '连接异常'
    const dotColor =
      connectionState === 'online'
        ? '#22c55e'
        : connectionState === 'error'
          ? '#ef4444'
          : '#f59e0b'
    const connectionDetail =
      connectionText && connectionText.replace(/\.+$/, '') !== statusText ? connectionText : ''
    const connectionInfoRows = []
    if (live.playerNickname) connectionInfoRows.push(['玩家', live.playerNickname])
    if (live.playerUid) connectionInfoRows.push(['UID', String(live.playerUid)])
    connectionInfoRows.push(
      [
        '网页地图',
        `${activeWebMapId}（${defaultWebMapName(activeWebMapId)}${
          CONFIG.worldToOfficial ? '' : ' · 未标定'
        }）`,
      ],
      ['游戏场景', formatGameSceneLabel(live.sceneId)],
      ['实体', entityText],
    )
    if (connectionDetail) connectionInfoRows.push(['连接详情', connectionDetail])
    return html`
      <span
        class="gi-live-connection"
        aria-label=${detailTitle}
        onMouseEnter=${() => setConnectionInfoOpen(true)}
        onMouseLeave=${() => setConnectionInfoOpen(false)}
      >
        <span
          class="gi-live-dot"
          style=${{ background: dotColor, color: dotColor }}
        ></span>
        <span>${statusText}</span>
        ${connectionInfoOpen &&
        html`
          <div class="gi-live-connection-info" role="tooltip">
            <strong class="gi-live-connection-info-title">${statusText}</strong>
            <div class="gi-live-connection-info-body">
              ${connectionInfoRows.map(
                ([label, value]) => html`
                  <div class="gi-live-connection-info-row" key=${label}>
                    <span class="gi-live-connection-info-key">${label}</span>
                    <span class="gi-live-connection-info-val">${value}</span>
                  </div>
                `,
              )}
            </div>
          </div>
        `}
      </span>
    `
  }

  function HudView() {
    return html`
      <div
        class="gi-live-hud"
        onPointerDown=${stopUiEvent}
        onMouseDown=${stopUiEvent}
        onClick=${stopUiEvent}
        onDblClick=${stopUiEvent}
        onWheel=${stopUiEvent}
        onContextMenu=${stopUiEvent}
      >
        <${ConnectionStatusControl} />
        <div
          class="gi-live-api-control"
          onPointerDown=${stopUiEvent}
          onMouseDown=${stopUiEvent}
          onClick=${stopUiEvent}
          onDblClick=${stopUiEvent}
          onWheel=${stopUiEvent}
          onContextMenu=${stopUiEvent}
        >
          <button
            type="button"
            class=${`gi-live-btn-api${apiSettings.open ? ' active' : ''}`}
            title="实时地图显示设置"
            onClick=${actionHandler(toggleApiSettingsPanel)}
          >
            设置
          </button>
          <${ApiSettingsPanel} />
        </div>
        <button
          type="button"
          class="gi-live-btn-locate"
          onClick=${actionHandler(locatePlayer)}
        >
          定位玩家
        </button>
        <${FollowControl} />
        <button
          type="button"
          class=${`gi-live-btn-calibrate${calibration.open ? ' active' : ''}`}
          title="在地图上选点校准坐标变换"
          onClick=${actionHandler(toggleCalibrationPanel)}
        >
          标定
        </button>
        <${FilterControl} />
      </div>
    `
  }

  function CalibrationPanel() {
    if (!calibration.open) return null
    const webMapName = defaultWebMapName(activeWebMapId)
    const calibrated = Boolean(CONFIG.worldToOfficial)
    const sceneId =
      live.sceneId === null || live.sceneId === undefined ? null : String(live.sceneId)
    const mappedWebMapId = sceneId === null ? null : SCENE_WEB_MAP_IDS[sceneId]
    const mappingHint =
      sceneId === null
        ? '尚未收到游戏场景；收到后会自动切换到对应网页地图'
        : mappedWebMapId
          ? `游戏场景 ${sceneId} → 网页地图 ${mappedWebMapId}（切场景时自动跟随）`
          : `游戏场景 ${sceneId} 尚未配置自动切图映射`
    return html`
      <div
        class="gi-live-calibration"
        onPointerDown=${stopUiEvent}
        onMouseDown=${stopUiEvent}
        onClick=${stopUiEvent}
        onDblClick=${stopUiEvent}
        onWheel=${stopUiEvent}
        onContextMenu=${stopUiEvent}
      >
        <div class="gi-live-cal-header">
          <div class="gi-live-cal-heading">
            <strong class="gi-live-cal-title">地图标定</strong>
            <span class=${`gi-live-cal-target${calibrated ? '' : ' uncalibrated'}`}>
              网页地图 ${activeWebMapId} · ${webMapName} · ${calibrated ? '已标定' : '未标定（暂用默认坐标）'}
            </span>
          </div>
          <button
            type="button"
            class="gi-live-cal-btn"
            onClick=${actionHandler(() => setCalibrationOpen(false))}
          >
            ×
          </button>
        </div>
        <div class="gi-live-cal-mapping">${mappingHint}</div>
        <div>
          ${calibration.points.map((point, index) => {
            const labelParts = []
            if (point.entityLabel) labelParts.push(`实体 ${point.entityLabel}`)
            if (Number.isFinite(point.lat) && Number.isFinite(point.lng)) {
              labelParts.push(`地图 ${point.lat.toFixed(4)}, ${point.lng.toFixed(4)}`)
            }
            const mapText = labelParts.length ? labelParts.join(' · ') : '实体/地图: 未选'
            const pickingMap = calibration.pickIndex === index
            const pickingEntity = calibration.pickEntityIndex === index
            const editable = (field) => (event) => {
              point[field] = event.target.value
              calibration.error = ''
              calibration.message = ''
              saveConfig()
              updateCalibrationStatus()
              scheduleDraw()
            }
            return html`
              <div class="gi-live-cal-row" key=${index}>
                <div class="gi-live-cal-row-head">
                  <strong class="gi-live-cal-label">点 ${index + 1}</strong>
                  <span class="gi-live-cal-map">${mapText}</span>
                  <button
                    type="button"
                    class=${`gi-live-cal-btn${pickingEntity ? ' accent' : ''}`}
                    onClick=${actionHandler(() => {
                      calibration.pickEntityIndex = index
                      calibration.pickIndex = null
                      calibration.error = ''
                      calibration.message = '请在地图上点击一个实体标记（或玩家箭头）'
                      updateCalibrationCursor()
                      renderCalibrationPanel()
                      updateCalibrationStatus()
                      scheduleDraw()
                    })}
                  >
                    ${pickingEntity ? '点击实体...' : '选实体'}
                  </button>
                  <button
                    type="button"
                    class=${`gi-live-cal-btn${pickingMap ? ' accent' : ''}`}
                    onClick=${actionHandler(() => {
                      calibration.pickIndex = index
                      calibration.pickEntityIndex = null
                      calibration.error = ''
                      calibration.message = '请在地图上点击对应位置'
                      updateCalibrationCursor()
                      renderCalibrationPanel()
                      updateCalibrationStatus()
                      scheduleDraw()
                    })}
                  >
                    ${pickingMap ? '点击地图...' : '选点'}
                  </button>
                  <button
                    type="button"
                    class="gi-live-cal-btn"
                    onClick=${actionHandler(() => {
                      if (!live.playerPos) {
                        calibration.error = '当前没有玩家坐标'
                        updateCalibrationStatus()
                        return
                      }
                      point.x = formatCalibrationNumber(live.playerPos.x)
                      point.z = formatCalibrationNumber(live.playerPos.z)
                      point.entityLabel = '玩家'
                      calibration.error = ''
                      calibration.message = ''
                      saveConfig()
                      renderCalibrationPanel()
                      scheduleDraw()
                    })}
                  >
                    取玩家
                  </button>
                  ${calibration.points.length > 2 &&
                  html`
                    <button
                      type="button"
                      class="gi-live-cal-btn"
                      onClick=${actionHandler(() => {
                        calibration.points.splice(index, 1)
                        if (calibration.pickIndex === index) calibration.pickIndex = null
                        else if (calibration.pickIndex !== null && calibration.pickIndex > index) {
                          calibration.pickIndex -= 1
                        }
                        if (calibration.pickEntityIndex === index) {
                          calibration.pickEntityIndex = null
                        } else if (
                          calibration.pickEntityIndex !== null &&
                          calibration.pickEntityIndex > index
                        ) {
                          calibration.pickEntityIndex -= 1
                        }
                        saveConfig()
                        renderCalibrationPanel()
                        scheduleDraw()
                      })}
                    >
                      删除
                    </button>
                  `}
                </div>
                <div class="gi-live-cal-inputs">
                  <span class="gi-live-cal-axis">X</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    class="gi-live-cal-input"
                    placeholder="游戏 X"
                    value=${point.x}
                    onInput=${editable('x')}
                    onKeyDown=${stopUiEvent}
                  />
                  <span class="gi-live-cal-axis">Z</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    class="gi-live-cal-input"
                    placeholder="游戏 Z"
                    value=${point.z}
                    onInput=${editable('z')}
                    onKeyDown=${stopUiEvent}
                  />
                </div>
              </div>
            `
          })}
        </div>
        <div
          class="gi-live-cal-status"
          style=${{ color: calibration.error ? '#fca5a5' : '#86efac' }}
        >
          ${calibration.error || calibration.message}
        </div>
        <div class="gi-live-cal-footer">
          <button
            type="button"
            class="gi-live-cal-btn"
            onClick=${actionHandler(() => {
              calibration.points.push(newCalibrationPoint())
              calibration.error = ''
              calibration.message = ''
              saveConfig()
              renderCalibrationPanel()
            })}
          >
            添加测点
          </button>
          <button
            type="button"
            class="gi-live-cal-btn accent"
            onClick=${actionHandler(applyCalibration)}
          >
            应用标定
          </button>
          <button
            type="button"
            class="gi-live-cal-btn"
            onClick=${actionHandler(clearCalibration)}
          >
            ${defaultCalibrationForWebMap(activeWebMapId) ? '恢复默认' : '清除标定'}
          </button>
        </div>
      </div>
    `
  }

  function ApiSettingsPanel() {
    if (!apiSettings.open) return null
    return html`
      <div
        class="gi-live-api-settings"
        onPointerDown=${stopUiEvent}
        onMouseDown=${stopUiEvent}
        onClick=${stopUiEvent}
        onDblClick=${stopUiEvent}
        onWheel=${stopUiEvent}
        onContextMenu=${stopUiEvent}
      >
        <div class="gi-live-api-header">
          <strong class="gi-live-api-title">设置</strong>
          <button
            type="button"
            class="gi-live-cal-btn gi-live-api-close"
            title="关闭设置"
            onClick=${actionHandler(closeApiSettingsPanel)}
          >
            ×
          </button>
        </div>
        <div class="gi-live-api-options">
          <label
            class="gi-live-api-option"
            title="游戏场景变化时自动打开对应的网页地图，并在切换后定位一次玩家"
          >
            <input
              type="checkbox"
              class="gi-live-checkbox"
              checked=${autoSwitchWebMapEnabled}
              onChange=${(event) => setAutoSwitchWebMap(event.target.checked)}
            />
            <span>自动切换地图</span>
          </label>
          <label
            class="gi-live-api-option"
            title="隐藏地图容器的全部同辈组件（筛选面板、操作按钮、传送开关、二维码等），保留地图容器及其中的标记、弹窗、Leaflet 控件与实时标记 HUD"
          >
            <input
              type="checkbox"
              class="gi-live-checkbox"
              checked=${hideWebMapUiEnabled}
              onChange=${(event) => setHideWebMapUi(event.target.checked)}
            />
            <span>隐藏网页地图组件</span>
          </label>
        </div>
      </div>
    `
  }

  function PopupView() {
    const data = overlay?.popupData
    const point = overlay?.popupPoint
    const signature = overlay?.popupSignature || ''
    const ref = useRef(null)
    const timerRef = useRef(null)
    const [pos, setPos] = useState(null)
    const [copyLabel, setCopyLabel] = useState('复制')
    useEffect(() => {
      setCopyLabel('复制')
      setPos(null)
    }, [signature])
    useEffect(() => () => clearTimeout(timerRef.current), [])
    useEffect(() => {
      if (!data || !point || !ref.current) {
        setPos(null)
        return
      }
      const popupWidth = ref.current.offsetWidth || 200
      const popupHeight = ref.current.offsetHeight || 100
      const width = overlay?.width || 0
      const height = overlay?.height || 0
      let left = point.x + 12
      if (left + popupWidth > width - 8) left = point.x - popupWidth - 12
      if (left < 8) left = 8
      let top = point.y - popupHeight - 10
      if (top < 8) top = point.y + 12
      if (top + popupHeight > height - 8) {
        top = Math.max(8, height - popupHeight - 8)
      }
      setPos({ left: Math.round(left), top: Math.round(top) })
    }, [signature, point?.x, point?.y, overlay?.width, overlay?.height])
    if (!data) return null
    const left = pos ? pos.left : Math.round((point?.x ?? 0) + 12)
    const top = pos ? pos.top : Math.round((point?.y ?? 0) - 10)
    const copyColor =
      copyLabel === '复制失败' ? '#fca5a5' : copyLabel === '已复制' ? '#86efac' : '#cbd5e1'
    return html`
      <div
        class="gi-live-popup"
        ref=${ref}
        style=${{ left: `${left}px`, top: `${top}px` }}
        onPointerDown=${stopUiEvent}
        onMouseDown=${stopUiEvent}
        onClick=${stopUiEvent}
        onDblClick=${stopUiEvent}
        onWheel=${stopUiEvent}
        onContextMenu=${stopUiEvent}
      >
        <div class="gi-live-popup-header">
          <strong class="gi-live-popup-title">${data.title}</strong>
          <div class="gi-live-popup-actions">
            <button
              type="button"
              class="gi-live-popup-copy"
              style=${{ color: copyColor }}
              title="复制信息窗内容"
              onClick=${(event) => {
                event.preventDefault()
                event.stopPropagation()
                const text = overlay?.popupCopyText || ''
                if (!text) return
                copyTextToClipboard(text).then((ok) => {
                  setCopyLabel(ok ? '已复制' : '复制失败')
                  clearTimeout(timerRef.current)
                  timerRef.current = setTimeout(() => setCopyLabel('复制'), 1200)
                })
              }}
            >
              ${copyLabel}
            </button>
            <button
              type="button"
              class="gi-live-popup-close"
              onClick=${actionHandler(clearSelection)}
            >
              ×
            </button>
          </div>
        </div>
        <div class="gi-live-popup-body">
          ${data.rows.map(
            ([label, value]) => html`
              <div class="gi-live-popup-row" key=${label}>
                <span class="gi-live-popup-key">${label}</span>
                <span class="gi-live-popup-val">${value}</span>
              </div>
            `,
          )}
          ${data.footerRows && data.footerRows.length > 0
            ? html`<div class="gi-live-popup-divider" role="separator"></div>`
            : null}
          ${(data.footerRows || []).map(
            ([label, value]) => html`
              <div class="gi-live-popup-row" key=${label}>
                <span class="gi-live-popup-key">${label}</span>
                <span class="gi-live-popup-val">${value}</span>
              </div>
            `,
          )}
        </div>
      </div>
    `
  }

  function OverlayUI() {
    useUiTick()
    return html`
      <${Fragment}>
        <${HudView} />
        <${CalibrationPanel} />
        <${PopupView} />
      </${Fragment}>
    `
  }
