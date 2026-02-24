const FILTER_DEFS = [
  {
    id: 'ascii',
    label: 'ASCII',
    params: [{ key: 'size', label: 'Size', min: 4, max: 20, step: 0.5, default: 8 }]
  },
  {
    id: 'bulge',
    label: 'Bulge / Pinch',
    params: [
      { key: 'radius', label: 'Radius', min: 0, max: 500, step: 10, default: 300 },
      { key: 'strength', label: 'Strength', min: -1, max: 1, step: 0.05, default: 0.5 }
    ]
  },
  {
    id: 'crosshatch',
    label: 'Cross-Hatch',
    params: [
      { key: 'lineBlend', label: 'Lines', min: 0, max: 1, step: 0.05, default: 1.0 },
      { key: 'bgBlend', label: 'Background', min: 0, max: 1, step: 0.05, default: 0.0 }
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
      { key: 'blur', label: 'Blur', min: 0, max: 20, step: 1, default: 4 },
      { key: 'distance', label: 'Distance', min: 0, max: 50, step: 1, default: 10 }
    ]
  },
  {
    id: 'tiltshift',
    label: 'Tilt Shift',
    params: [{ key: 'gradientBlur', label: 'Blur', min: 0, max: 600, step: 10, default: 300 }]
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
    bottom: 20px;
    right: 20px;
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
  .filter-row { margin-bottom: 10px; }
  .filter-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-weight: bold;
    margin-bottom: 4px;
  }
  .filter-header-left {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .filter-header input[type=checkbox] { cursor: pointer; }
  .order-btns {
    display: flex;
    gap: 2px;
  }
  .order-btn {
    background: none;
    border: 1px solid #444;
    border-radius: 3px;
    color: #888;
    cursor: pointer;
    padding: 1px 4px;
    font-size: 9px;
    line-height: 1.4;
  }
  .order-btn:hover:not(:disabled) { color: #e8e8e8; border-color: #888; }
  .order-btn:disabled { color: #333; border-color: #2a2a2a; cursor: default; }
  .param-row {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-left: 20px;
    margin-bottom: 2px;
  }
  .param-row label { min-width: 60px; color: #aaa; font-size: 11px; }
  .param-row input[type=range] { flex: 1; }
  .param-row span { min-width: 32px; text-align: right; font-size: 11px; color: #ccc; }
  h3 {
    margin: 0 0 10px 0;
    font-size: 14px;
    color: #a0a0ff;
    border-bottom: 1px solid #333;
    padding-bottom: 6px;
  }
`

/**
 * Creates the Shadow DOM filter panel.
 * onChange is called with the current filterConfigs array whenever anything changes.
 */
export function createUI(onChange) {
  // Combined state: def + runtime values, in user-controlled order
  let items = FILTER_DEFS.map((def) => ({
    def,
    enabled: false,
    params: Object.fromEntries(def.params.map((p) => [p.key, p.default]))
  }))

  function emit() {
    onChange(items.map((item) => ({
      id: item.def.id,
      enabled: item.enabled,
      params: { ...item.params }
    })))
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

  const title = document.createElement('h3')
  title.textContent = 'Filters'
  panel.appendChild(title)

  const rowsContainer = document.createElement('div')
  panel.appendChild(rowsContainer)

  toggleBtn.addEventListener('click', () => panel.classList.toggle('open'))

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

  function renderRows() {
    rowsContainer.innerHTML = ''

    items.forEach((item, i) => {
      const { def } = item
      const row = document.createElement('div')
      row.className = 'filter-row'

      // --- Header: [checkbox label] [▲ ▼] ---
      const header = document.createElement('div')
      header.className = 'filter-header'

      const left = document.createElement('div')
      left.className = 'filter-header-left'

      const checkbox = document.createElement('input')
      checkbox.type = 'checkbox'
      checkbox.checked = item.enabled
      checkbox.addEventListener('change', () => {
        item.enabled = checkbox.checked
        emit()
      })

      const lbl = document.createElement('label')
      lbl.textContent = def.label

      left.appendChild(checkbox)
      left.appendChild(lbl)

      const orderBtns = document.createElement('div')
      orderBtns.className = 'order-btns'

      const upBtn = document.createElement('button')
      upBtn.className = 'order-btn'
      upBtn.textContent = '▲'
      upBtn.disabled = i === 0
      upBtn.title = 'Move up'
      upBtn.addEventListener('click', () => {
        ;[items[i - 1], items[i]] = [items[i], items[i - 1]]
        renderRows()
        emit()
      })

      const downBtn = document.createElement('button')
      downBtn.className = 'order-btn'
      downBtn.textContent = '▼'
      downBtn.disabled = i === items.length - 1
      downBtn.title = 'Move down'
      downBtn.addEventListener('click', () => {
        ;[items[i], items[i + 1]] = [items[i + 1], items[i]]
        renderRows()
        emit()
      })

      orderBtns.appendChild(upBtn)
      orderBtns.appendChild(downBtn)
      header.appendChild(left)
      header.appendChild(orderBtns)
      row.appendChild(header)

      // --- Param sliders ---
      def.params.forEach((param) => {
        const paramRow = document.createElement('div')
        paramRow.className = 'param-row'

        const paramLabel = document.createElement('label')
        paramLabel.textContent = param.label

        const slider = document.createElement('input')
        slider.type = 'range'
        slider.min = param.min
        slider.max = param.max
        slider.step = param.step
        slider.value = item.params[param.key]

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
        row.appendChild(paramRow)
      })

      rowsContainer.appendChild(row)
    })
  }

  renderRows()
}
