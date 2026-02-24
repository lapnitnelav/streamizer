import { loadSettings, saveSettings, loadDomainExcluded, saveDomainExcluded } from './storage.js'

const FILTER_DEFS = [
  {
    id: 'ascii',
    label: 'ASCII',
    params: [
      { key: 'size', label: 'Size', min: 4, max: 20, step: 0.5, default: 8 },
      {
        key: 'replaceColor', label: 'Colors', type: 'radio',
        options: [{ value: 0, label: 'Video' }, { value: 1, label: 'Solid' }],
        default: 0
      },
      {
        key: 'color', label: 'Color', type: 'color', default: '#ffffff',
        showWhen: { key: 'replaceColor', value: 1 }
      }
    ]
  },
  {
    id: 'bulge',
    label: 'Bulge / Pinch',
    params: [
      { key: 'centerX', label: 'Center X', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'centerY', label: 'Center Y', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'radius', label: 'Radius', min: 0, max: 500, step: 5, default: 100 },
      { key: 'strength', label: 'Strength', min: -1, max: 1, step: 0.05, default: 1 }
    ]
  },
  {
    id: 'crosshatch',
    label: 'Cross-Hatch',
    params: [
      { key: 'lineBlend', label: 'Lines', min: 0, max: 1, step: 0.05, default: 1.0 },
      {
        key: 'whiteBg', label: 'Background', type: 'radio',
        options: [{ value: 0, label: 'Video' }, { value: 1, label: 'White' }],
        default: 0
      },
      { key: 'bgBlend', label: 'Opacity', min: 0, max: 1, step: 0.05, default: 0.0, showWhen: { key: 'whiteBg', value: 0 } },
      { key: 'levels', label: 'Levels', min: 1, max: 8, step: 1, default: 8 },
      {
        key: 'useVideoColor', label: 'Line Color', type: 'radio',
        options: [{ value: 0, label: 'Black' }, { value: 1, label: 'Video' }],
        default: 0
      }
    ]
  },
  {
    id: 'dots',
    label: 'Dots',
    params: [
      { key: 'lineBlend', label: 'Dots', min: 0, max: 1, step: 0.05, default: 1.0 },
      {
        key: 'whiteBg', label: 'Background', type: 'radio',
        options: [{ value: 0, label: 'Video' }, { value: 1, label: 'White' }],
        default: 0
      },
      { key: 'bgBlend', label: 'Opacity', min: 0, max: 1, step: 0.05, default: 0.0, showWhen: { key: 'whiteBg', value: 0 } },
      { key: 'cellSize', label: 'Cell size', min: 4, max: 24, step: 1, default: 8 },
      { key: 'maxDot', label: 'Max dot', min: 0.1, max: 1.0, step: 0.05, default: 0.9 },
      {
        key: 'useVideoColor', label: 'Dot color', type: 'radio',
        options: [{ value: 0, label: 'Black' }, { value: 1, label: 'Video' }],
        default: 0
      }
    ]
  },
  {
    id: 'crosshatch-orig',
    label: 'Cross-Hatch (Original)',
    params: []
  },
  {
    id: 'dropshadow',
    label: 'Drop Shadow',
    params: [
      { key: 'offsetX', label: 'Offset X', min: -50, max: 50, step: 1, default: 4 },
      { key: 'offsetY', label: 'Offset Y', min: -50, max: 50, step: 1, default: 4 },
      { key: 'blur', label: 'Blur', min: 0, max: 20, step: 0.5, default: 2 },
      { key: 'alpha', label: 'Alpha', min: 0, max: 1, step: 0.05, default: 0.5 }
    ]
  },
  {
    id: 'tiltshift',
    label: 'Tilt Shift',
    params: [
      { key: 'blur', label: 'Blur', min: 0, max: 200, step: 5, default: 100 },
      { key: 'gradientBlur', label: 'Gradient', min: 0, max: 600, step: 10, default: 600 },
      { key: 'startX', label: 'Start X', min: 0, max: 2000, step: 10, default: 0 },
      { key: 'startY', label: 'Start Y', min: 0, max: 1200, step: 10, default: 540 },
      { key: 'endX', label: 'End X', min: 0, max: 2000, step: 10, default: 1920 },
      { key: 'endY', label: 'End Y', min: 0, max: 1200, step: 10, default: 540 }
    ]
  },
  {
    id: 'blur',
    label: 'Blur',
    params: [{ key: 'strength', label: 'Strength', min: 0, max: 20, step: 0.5, default: 8 }]
  }
]

const CSS = `
  :host {
    all: initial;
    font-family: system-ui, sans-serif;
    font-size: 13px;
    color: #e8e8e8;
  }
  #toggle-btn {
    position: fixed;
    bottom: 28px;
    right: 28px;
    z-index: 2147483647;
    background: #1a1a2e;
    color: #e8e8e8;
    border: 1px solid #444;
    border-radius: 6px;
    padding: 6px 12px;
    cursor: pointer;
    font-size: 13px;
    font-family: system-ui, sans-serif;
  }
  #toggle-btn:hover { background: #2a2a4e; }
  #panel {
    position: fixed;
    bottom: 56px;
    right: 20px;
    z-index: 2147483647;
    background: #1a1a2e;
    border: 1px solid #444;
    border-radius: 8px;
    padding: 12px;
    width: 240px;
    max-height: 70vh;
    overflow-y: auto;
    display: none;
  }
  #panel.open { display: block; }
  .filter-row {
    margin-bottom: 10px;
    border-radius: 4px;
    transition: opacity 0.15s;
  }
  .filter-row.dragging { opacity: 0.35; }
  .filter-row.drag-over { outline: 2px solid #a0a0ff; outline-offset: 1px; }
  .panel-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
    border-bottom: 1px solid #333;
    padding-bottom: 6px;
  }
  .panel-header h3 {
    margin: 0;
    font-size: 14px;
    color: #a0a0ff;
    border: none;
    padding: 0;
  }
  .drag-mode-btn {
    background: none;
    border: 1px solid #333;
    border-radius: 3px;
    color: #555;
    cursor: pointer;
    padding: 2px 6px;
    font-size: 11px;
    font-family: system-ui, sans-serif;
    flex-shrink: 0;
  }
  .drag-mode-btn:hover { border-color: #666; color: #888; }
  .drag-mode-btn.active { border-color: #a0a0ff; color: #a0a0ff; }
  .filter-header {
    display: flex;
    align-items: center;
    gap: 6px;
    font-weight: bold;
    margin-bottom: 4px;
    cursor: default;
    user-select: none;
  }
  .drag-active .filter-header { cursor: grab; }
  .drag-active .filter-header:active { cursor: grabbing; }
  .drag-grip {
    color: #333;
    font-size: 13px;
    flex-shrink: 0;
    transition: color 0.15s;
  }
  .drag-active .drag-grip { color: #777; }
  .filter-header-left {
    display: flex;
    align-items: center;
    gap: 6px;
    flex: 1;
  }
  .filter-header input[type=checkbox] { cursor: pointer; }
  .param-row {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-left: 20px;
    margin-bottom: 2px;
  }
  .param-row label { min-width: 60px; color: #aaa; font-size: 11px; }
  .param-row input[type=range] { flex: 1; cursor: pointer; }
  .param-row span { min-width: 32px; text-align: right; font-size: 11px; color: #ccc; }
  .radio-options { display: flex; align-items: center; gap: 8px; flex: 1; }
  .radio-options input[type=radio] { cursor: pointer; accent-color: #a0a0ff; margin: 0; }
  .radio-options label { min-width: unset; color: #ccc; cursor: pointer; }
  .param-row input[type=color] {
    width: 36px; height: 20px;
    border: 1px solid #444; border-radius: 3px;
    cursor: pointer; padding: 1px 2px;
    background: #222;
  }
  .panel-footer {
    margin-top: 10px;
    padding-top: 8px;
    border-top: 1px solid #333;
  }
  .domain-exclude-row {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: #888;
    cursor: pointer;
    user-select: none;
  }
  .domain-exclude-row input[type=checkbox] { cursor: pointer; accent-color: #ff6b6b; }
  .domain-exclude-row.active { color: #ff6b6b; }
  .black-bg-row {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: #888;
    cursor: pointer;
    user-select: none;
    margin-bottom: 6px;
  }
  .black-bg-row input[type=checkbox] { cursor: pointer; accent-color: #e8e8e8; }
  .black-bg-row.active { color: #e8e8e8; }
`

/**
 * Creates the Shadow DOM filter panel.
 * Loads saved settings for the current URL from chrome.storage.local.
 * onChange is called with the current filterConfigs array whenever anything changes.
 */
export async function createUI(onChange, onExcludeChange, onBlackBgChange) {
  // --- Default items ---
  let items = FILTER_DEFS.map((def) => ({
    def,
    enabled: false,
    params: Object.fromEntries(def.params.map((p) => [p.key, p.default]))
  }))

  // --- Load saved settings and domain exclusion state ---
  const [savedRaw, domainExcluded] = await Promise.all([loadSettings(), loadDomainExcluded()])
  // Support both old format (plain array) and new format ({ filters, blackBg })
  const saved = Array.isArray(savedRaw) ? savedRaw : savedRaw?.filters ?? null
  let blackBg = Array.isArray(savedRaw) ? false : (savedRaw?.blackBg ?? false)
  if (saved) {
    const defMap = Object.fromEntries(FILTER_DEFS.map((d) => [d.id, d]))
    // Rebuild in saved order, merging saved params over defaults
    const reordered = saved
      .filter((s) => defMap[s.id])
      .map((s) => ({
        def: defMap[s.id],
        enabled: s.enabled,
        params: {
          ...Object.fromEntries(defMap[s.id].params.map((p) => [p.key, p.default])),
          ...s.params
        }
      }))
    // Append any filters added since settings were saved
    const savedIds = new Set(saved.map((s) => s.id))
    for (const def of FILTER_DEFS) {
      if (!savedIds.has(def.id)) {
        reordered.push({
          def,
          enabled: false,
          params: Object.fromEntries(def.params.map((p) => [p.key, p.default]))
        })
      }
    }
    items = reordered
  }

  // --- Debounced save ---
  let saveTimer = null
  function scheduleSave() {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      saveSettings({
        filters: items.map((item) => ({
          id: item.def.id,
          enabled: item.enabled,
          params: { ...item.params }
        })),
        blackBg
      })
    }, 500)
  }

  function emit() {
    onChange(items.map((item) => ({
      id: item.def.id,
      enabled: item.enabled,
      params: { ...item.params }
    })))
    scheduleSave()
  }

  // --- Shadow DOM host ---
  const host = document.createElement('div')
  document.body.appendChild(host)
  const shadow = host.attachShadow({ mode: 'open' })

  const style = document.createElement('style')
  style.textContent = CSS
  shadow.appendChild(style)

  // --- Toggle button ---
  const toggleBtn = document.createElement('button')
  toggleBtn.id = 'toggle-btn'
  toggleBtn.textContent = '🎞 Streamizer'
  shadow.appendChild(toggleBtn)

  // --- Panel ---
  const panel = document.createElement('div')
  panel.id = 'panel'
  shadow.appendChild(panel)

  const panelHeader = document.createElement('div')
  panelHeader.className = 'panel-header'

  const title = document.createElement('h3')
  title.textContent = 'Filters'

  const dragModeBtn = document.createElement('button')
  dragModeBtn.className = 'drag-mode-btn'
  dragModeBtn.textContent = '⠿ Reorder'
  dragModeBtn.title = 'Toggle drag-to-reorder'

  panelHeader.appendChild(title)
  panelHeader.appendChild(dragModeBtn)
  panel.appendChild(panelHeader)

  const rowsContainer = document.createElement('div')
  panel.appendChild(rowsContainer)

  toggleBtn.addEventListener('click', () => panel.classList.toggle('open'))

  // --- Drag mode toggle ---
  let dragModeEnabled = false
  dragModeBtn.addEventListener('click', () => {
    dragModeEnabled = !dragModeEnabled
    dragModeBtn.classList.toggle('active', dragModeEnabled)
    rowsContainer.classList.toggle('drag-active', dragModeEnabled)
    rowsContainer.querySelectorAll('.filter-row').forEach((row) => {
      row.draggable = dragModeEnabled
    })
  })

  // --- Fullscreen: move host into/out of the fullscreen element ---
  function syncHost() {
    const fs = document.fullscreenElement || document.webkitFullscreenElement
    if (fs) {
      if (host.parentElement !== fs) fs.appendChild(host)
    } else {
      if (host.parentElement !== document.body) document.body.appendChild(host)
    }
  }
  document.addEventListener('fullscreenchange', syncHost)
  document.addEventListener('webkitfullscreenchange', syncHost)

  // --- Drag state ---
  let dragSrcIndex = null

  function renderRows() {
    rowsContainer.innerHTML = ''

    items.forEach((item, i) => {
      const { def } = item
      const row = document.createElement('div')
      row.className = 'filter-row'
      row.draggable = dragModeEnabled

      // --- Drag events ---
      row.addEventListener('dragstart', (e) => {
        dragSrcIndex = i
        e.dataTransfer.effectAllowed = 'move'
        // Delay so browser captures ghost image before opacity drops
        setTimeout(() => row.classList.add('dragging'), 0)
      })

      row.addEventListener('dragend', () => {
        row.classList.remove('dragging')
        rowsContainer.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'))
        dragSrcIndex = null
      })

      row.addEventListener('dragover', (e) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        if (dragSrcIndex !== null && dragSrcIndex !== i) {
          rowsContainer.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'))
          row.classList.add('drag-over')
        }
      })

      row.addEventListener('drop', (e) => {
        e.preventDefault()
        if (dragSrcIndex !== null && dragSrcIndex !== i) {
          const moved = items.splice(dragSrcIndex, 1)[0]
          items.splice(i, 0, moved)
          renderRows()
          emit()
        }
      })

      // --- Header: [⠿] [checkbox label] ---
      const header = document.createElement('div')
      header.className = 'filter-header'

      const grip = document.createElement('span')
      grip.className = 'drag-grip'
      grip.textContent = '⠿'
      grip.title = 'Drag to reorder'

      const left = document.createElement('div')
      left.className = 'filter-header-left'

      const checkbox = document.createElement('input')
      checkbox.type = 'checkbox'
      checkbox.checked = item.enabled
      // Stop mousedown so clicking checkbox doesn't start a row drag
      checkbox.addEventListener('mousedown', (e) => e.stopPropagation())
      checkbox.addEventListener('change', () => {
        item.enabled = checkbox.checked
        emit()
      })

      const lbl = document.createElement('label')
      lbl.textContent = def.label

      left.appendChild(checkbox)
      left.appendChild(lbl)
      header.appendChild(grip)
      header.appendChild(left)
      row.appendChild(header)

      // --- Param controls ---
      // conditionalRows tracks showWhen-gated elements for visibility refresh
      const conditionalRows = new Map()

      function refreshConditionals() {
        def.params.forEach((p) => {
          if (p.showWhen) {
            const el = conditionalRows.get(p.key)
            if (el) el.style.display = item.params[p.showWhen.key] === p.showWhen.value ? '' : 'none'
          }
        })
      }

      def.params.forEach((param) => {
        const type = param.type ?? 'range'
        const paramRow = document.createElement('div')
        paramRow.className = 'param-row'

        if (type === 'range') {
          const paramLabel = document.createElement('label')
          paramLabel.textContent = param.label

          const slider = document.createElement('input')
          slider.type = 'range'
          slider.min = param.min
          slider.max = param.max
          slider.step = param.step
          slider.value = item.params[param.key]
          slider.addEventListener('mousedown', (e) => e.stopPropagation())

          const valueDisplay = document.createElement('span')
          valueDisplay.textContent = item.params[param.key]

          slider.addEventListener('input', () => {
            const val = parseFloat(slider.value)
            item.params[param.key] = val
            valueDisplay.textContent = val
            emit()
          })

          paramRow.appendChild(paramLabel)
          paramRow.appendChild(slider)
          paramRow.appendChild(valueDisplay)

        } else if (type === 'radio') {
          const paramLabel = document.createElement('label')
          paramLabel.textContent = param.label

          const optionsDiv = document.createElement('div')
          optionsDiv.className = 'radio-options'

          param.options.forEach((opt) => {
            const id = `${item.def.id}-${param.key}-${opt.value}`
            const radio = document.createElement('input')
            radio.type = 'radio'
            radio.id = id
            radio.name = `${item.def.id}-${param.key}`
            radio.value = opt.value
            radio.checked = item.params[param.key] === opt.value
            radio.addEventListener('mousedown', (e) => e.stopPropagation())
            radio.addEventListener('change', () => {
              item.params[param.key] = opt.value
              emit()
              refreshConditionals()
            })

            const optLabel = document.createElement('label')
            optLabel.htmlFor = id
            optLabel.textContent = opt.label

            optionsDiv.appendChild(radio)
            optionsDiv.appendChild(optLabel)
          })

          paramRow.appendChild(paramLabel)
          paramRow.appendChild(optionsDiv)

        } else if (type === 'color') {
          const paramLabel = document.createElement('label')
          paramLabel.textContent = param.label

          const colorInput = document.createElement('input')
          colorInput.type = 'color'
          colorInput.value = item.params[param.key] ?? param.default
          colorInput.addEventListener('mousedown', (e) => e.stopPropagation())
          colorInput.addEventListener('input', () => {
            item.params[param.key] = colorInput.value
            emit()
          })

          paramRow.appendChild(paramLabel)
          paramRow.appendChild(colorInput)
        }

        if (param.showWhen) conditionalRows.set(param.key, paramRow)
        row.appendChild(paramRow)
      })

      refreshConditionals()

      rowsContainer.appendChild(row)
    })
  }

  // --- Panel footer: black background + domain exclusion toggles ---
  const footer = document.createElement('div')
  footer.className = 'panel-footer'

  // Black background toggle
  const blackBgRow = document.createElement('label')
  blackBgRow.className = 'black-bg-row' + (blackBg ? ' active' : '')

  const blackBgCheck = document.createElement('input')
  blackBgCheck.type = 'checkbox'
  blackBgCheck.checked = blackBg
  blackBgRow.appendChild(blackBgCheck)
  blackBgRow.appendChild(Object.assign(document.createElement('span'), { textContent: 'Gray background (anti-ghosting)' }))
  footer.appendChild(blackBgRow)

  blackBgCheck.addEventListener('change', () => {
    blackBg = blackBgCheck.checked
    blackBgRow.classList.toggle('active', blackBg)
    onBlackBgChange?.(blackBg)
    scheduleSave()
  })

  const excludeRow = document.createElement('label')
  excludeRow.className = 'domain-exclude-row' + (domainExcluded ? ' active' : '')

  const excludeCheck = document.createElement('input')
  excludeCheck.type = 'checkbox'
  excludeCheck.checked = domainExcluded

  const excludeLabel = document.createElement('span')
  excludeLabel.textContent = `Disable on ${location.hostname}`

  excludeRow.appendChild(excludeCheck)
  excludeRow.appendChild(excludeLabel)
  footer.appendChild(excludeRow)
  panel.appendChild(footer)

  excludeCheck.addEventListener('change', () => {
    const excluded = excludeCheck.checked
    excludeRow.classList.toggle('active', excluded)
    saveDomainExcluded(excluded)
    onExcludeChange?.(excluded)
  })

  renderRows()
  // Emit immediately so overlay picks up any saved filter state
  emit()
  onBlackBgChange?.(blackBg)

  function setVisible(v) {
    host.style.display = v ? '' : 'none'
  }

  return { setVisible }
}
