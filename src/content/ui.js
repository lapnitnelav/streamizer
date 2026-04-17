import { loadSettings, saveSettings, loadDomainExcluded, saveDomainExcluded, loadRecipes, saveRecipes } from './storage.js'
import CSS from './ui-panel.css?raw'
import PALETTE_CSS from './ui-palette.css?raw'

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
  },
  {
    id: 'crossstitch',
    label: 'Cross-Stitch',
    params: [
      { key: 'crossSize', label: 'Stitch Size', min: 6, max: 32, step: 1, default: 14 },
      { key: 'lightStr', label: 'Strength', min: 0, max: 1, step: 0.05, default: 1.0 },
      { key: 'vignette', label: 'Vignette', min: 0, max: 2, step: 0.1, default: 1.0 }
    ]
  },
  {
    id: 'ballpoint',
    label: 'Ballpoint',
    params: [
      { key: 'strength',  label: 'Strength',    min: 0,  max: 1,  step: 0.05, default: 1.0  },
      { key: 'edgeStr',   label: 'Edge Detail',  min: 1,  max: 20, step: 0.5,  default: 8.0  },
      { key: 'edgeLen',   label: 'Min Length',   min: 2,  max: 30, step: 1,    default: 12.0 },
      { key: 'density',       label: 'Sparsity',       min: 0,  max: 10, step: 0.5, default: 3.0  },
      { key: 'densityRadius', label: 'Sparsity Area',  min: 6,  max: 120, step: 2,   default: 24.0 },
      { key: 'vignette',      label: 'Vignette',       min: 0,  max: 2,  step: 0.1, default: 1.0  }
    ]
  }
]


/**
 * Build all param control rows for one filter item.
 * Returns a container div with the param rows appended.
 * onParamChange() is called after each param update.
 * idSuffix makes radio input IDs unique across views.
 */
function buildParamRows(item, onParamChange, idSuffix) {
  const container = document.createElement('div')
  const conditionalRows = new Map()

  function refreshConditionals() {
    item.def.params.forEach((p) => {
      if (p.showWhen) {
        const el = conditionalRows.get(p.key)
        if (el) el.style.display = item.params[p.showWhen.key] === p.showWhen.value ? '' : 'none'
      }
    })
  }

  item.def.params.forEach((param) => {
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
        onParamChange()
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
        const id = `${idSuffix}-${item.def.id}-${param.key}-${opt.value}`
        const radio = document.createElement('input')
        radio.type = 'radio'
        radio.id = id
        radio.name = `${idSuffix}-${item.def.id}-${param.key}`
        radio.value = opt.value
        radio.checked = item.params[param.key] === opt.value
        radio.addEventListener('mousedown', (e) => e.stopPropagation())
        radio.addEventListener('change', () => {
          item.params[param.key] = opt.value
          onParamChange()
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
        onParamChange()
      })

      paramRow.appendChild(paramLabel)
      paramRow.appendChild(colorInput)
    }

    if (param.showWhen) conditionalRows.set(param.key, paramRow)
    container.appendChild(paramRow)
  })

  refreshConditionals()
  return container
}

/**
 * Creates the Shadow DOM filter panel.
 * onChange(filterConfigs) — called whenever filters change.
 * onExcludeChange(excluded) — called when domain exclusion changes.
 * onBlackBgChange(blackBg) — called when gray background changes.
 * onReveal(durationSec | null, direction) — null = reset, number = animate reveal over that many seconds.
 * onTimelapse(sec | null) — null = off, number = refresh interval in seconds.
 * onTimelapseReveal(duration | null, direction) — null = instant swap; number = reveal animation duration.
 */
export async function createUI(onChange, onExcludeChange, onBlackBgChange, onReveal, onTimelapse, onTimelapseReveal) {
  // ── State ────────────────────────────────────────────────────────────────
  let items = FILTER_DEFS.map((def) => ({
    def,
    enabled: false,
    params: Object.fromEntries(def.params.map((p) => [p.key, p.default]))
  }))

  const [savedRaw, domainExcluded, loadedRecipes] = await Promise.all([
    loadSettings(), loadDomainExcluded(), loadRecipes()
  ])
  let recipes = loadedRecipes

  const saved = Array.isArray(savedRaw) ? savedRaw : savedRaw?.filters ?? null
  let blackBg = Array.isArray(savedRaw) ? false : (savedRaw?.blackBg ?? false)

  if (saved) {
    const defMap = Object.fromEntries(FILTER_DEFS.map((d) => [d.id, d]))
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
    const savedIds = new Set(saved.map((s) => s.id))
    for (const def of FILTER_DEFS) {
      if (!savedIds.has(def.id)) {
        reordered.push({ def, enabled: false, params: Object.fromEntries(def.params.map((p) => [p.key, p.default])) })
      }
    }
    items = reordered
  }

  const currentPageUrl = location.origin + location.pathname

  // ── Save / emit ──────────────────────────────────────────────────────────
  let saveTimer = null
  function scheduleSave() {
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      saveSettings({
        filters: items.map((item) => ({ id: item.def.id, enabled: item.enabled, params: { ...item.params } })),
        blackBg
      })
    }, 500)
  }

  function emit() {
    onChange(items.map((item) => ({ id: item.def.id, enabled: item.enabled, params: { ...item.params } })))
    scheduleSave()
  }

  // ── Main shadow DOM ───────────────────────────────────────────────────────
  const host = document.createElement('div')
  document.body.appendChild(host)
  const shadow = host.attachShadow({ mode: 'open' })

  const style = document.createElement('style')
  style.textContent = CSS
  shadow.appendChild(style)

  const toggleBtn = document.createElement('button')
  toggleBtn.id = 'toggle-btn'
  toggleBtn.textContent = '🎞 Streamizer'
  shadow.appendChild(toggleBtn)

  const panel = document.createElement('div')
  panel.id = 'panel'
  shadow.appendChild(panel)

  toggleBtn.addEventListener('click', () => panel.classList.toggle('open'))

  // ── Filter Palette (second Shadow DOM host) ───────────────────────────────
  const paletteHost = document.createElement('div')
  document.body.appendChild(paletteHost)
  const paletteShadow = paletteHost.attachShadow({ mode: 'open' })

  const paletteStyle = document.createElement('style')
  paletteStyle.textContent = PALETTE_CSS
  paletteShadow.appendChild(paletteStyle)

  const palettePanel = document.createElement('div')
  palettePanel.id = 'palette-panel'
  paletteShadow.appendChild(palettePanel)

  const paletteHeader = document.createElement('div')
  paletteHeader.className = 'palette-header'
  const paletteTitle = document.createElement('span')
  paletteTitle.className = 'palette-title'
  paletteTitle.textContent = 'Filters'
  const paletteCloseBtn = document.createElement('button')
  paletteCloseBtn.className = 'palette-close-btn'
  paletteCloseBtn.textContent = '×'
  paletteCloseBtn.title = 'Close palette'
  paletteHeader.appendChild(paletteTitle)
  paletteHeader.appendChild(paletteCloseBtn)
  palettePanel.appendChild(paletteHeader)

  const paletteItems = document.createElement('div')
  palettePanel.appendChild(paletteItems)

  function renderPalette() {
    paletteItems.innerHTML = ''
    FILTER_DEFS.forEach((def) => {
      const inRecipe = items.some((it) => it.def.id === def.id && it.enabled)
      const row = document.createElement('div')
      row.className = 'palette-item' + (inRecipe ? ' in-recipe' : '')
      row.draggable = !inRecipe
      row.title = inRecipe ? 'Already in recipe' : `Drag to add ${def.label}`

      const grip = document.createElement('span')
      grip.className = 'palette-grip'
      grip.textContent = '≡'

      const label = document.createElement('span')
      label.textContent = def.label

      row.appendChild(grip)
      row.appendChild(label)

      if (!inRecipe) {
        row.addEventListener('dragstart', (e) => {
          paletteDragId = def.id
          e.dataTransfer.setData('text/plain', def.id)
          e.dataTransfer.effectAllowed = 'copy'
        })
        row.addEventListener('dragend', () => { paletteDragId = null })
      }

      paletteItems.appendChild(row)
    })
  }

  function showPalette() {
    palettePanel.classList.add('open')
    paletteHost.style.display = ''
    renderPalette()
  }

  function hidePalette() {
    palettePanel.classList.remove('open')
  }

  paletteCloseBtn.addEventListener('click', hidePalette)

  // ── Fullscreen sync (both hosts) ─────────────────────────────────────────
  function syncHosts() {
    const fs = document.fullscreenElement || document.webkitFullscreenElement
    if (fs) {
      if (host.parentElement !== fs) fs.appendChild(host)
      if (paletteHost.parentElement !== fs) fs.appendChild(paletteHost)
    } else {
      if (host.parentElement !== document.body) document.body.appendChild(host)
      if (paletteHost.parentElement !== document.body) document.body.appendChild(paletteHost)
    }
  }
  document.addEventListener('fullscreenchange', syncHosts)
  document.addEventListener('webkitfullscreenchange', syncHosts)

  // ══════════════════════════════════════════════════════════════════════════
  //  VIEW: Filters
  // ══════════════════════════════════════════════════════════════════════════
  const filtersView = document.createElement('div')
  filtersView.id = 'filters-view'
  panel.appendChild(filtersView)

  // Header
  const filtersPanelHeader = document.createElement('div')
  filtersPanelHeader.className = 'panel-header'

  const filtersTitle = document.createElement('h3')
  filtersTitle.textContent = 'Filters'

  const dragModeBtn = document.createElement('button')
  dragModeBtn.className = 'header-btn'
  dragModeBtn.textContent = '⠿ Reorder'
  dragModeBtn.title = 'Toggle drag-to-reorder'

  const filtersAddBtn = document.createElement('button')
  filtersAddBtn.className = 'header-btn'
  filtersAddBtn.textContent = '🎛'
  filtersAddBtn.title = 'Add filter'

  const recipesNavBtn = document.createElement('button')
  recipesNavBtn.className = 'header-btn'
  recipesNavBtn.textContent = 'Recipes'

  filtersPanelHeader.appendChild(filtersTitle)
  filtersPanelHeader.appendChild(dragModeBtn)
  filtersPanelHeader.appendChild(filtersAddBtn)
  filtersPanelHeader.appendChild(recipesNavBtn)
  filtersView.appendChild(filtersPanelHeader)

  // Filter rows container
  const rowsContainer = document.createElement('div')
  filtersView.appendChild(rowsContainer)

  // Body-level fallback drop target for palette drops between rows
  rowsContainer.addEventListener('dragover', (e) => {
    if (paletteDragId !== null) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' }
  })
  rowsContainer.addEventListener('drop', (e) => {
    if (paletteDragId !== null) { e.preventDefault(); handlePaletteDrop(e, null) }
  })

  // Footer
  const filtersFooter = document.createElement('div')
  filtersFooter.className = 'panel-footer'

  // Save-as-recipe row
  const saveRecipeRow = document.createElement('div')
  saveRecipeRow.className = 'save-recipe-row'

  const saveRecipeInput = document.createElement('input')
  saveRecipeInput.type = 'text'
  saveRecipeInput.className = 'save-recipe-input'
  saveRecipeInput.placeholder = 'Recipe name\u2026'

  const saveRecipeGlobalLabel = document.createElement('label')
  saveRecipeGlobalLabel.className = 'save-recipe-global'
  const saveRecipeGlobalCheck = document.createElement('input')
  saveRecipeGlobalCheck.type = 'checkbox'
  saveRecipeGlobalLabel.appendChild(saveRecipeGlobalCheck)
  saveRecipeGlobalLabel.appendChild(Object.assign(document.createElement('span'), { textContent: '\u2605' }))

  const saveRecipeBtn = document.createElement('button')
  saveRecipeBtn.className = 'save-recipe-btn'
  saveRecipeBtn.textContent = 'Save'
  saveRecipeBtn.title = 'Save as recipe'

  saveRecipeRow.appendChild(saveRecipeInput)
  saveRecipeRow.appendChild(saveRecipeGlobalLabel)
  saveRecipeRow.appendChild(saveRecipeBtn)
  filtersFooter.appendChild(saveRecipeRow)

  // Draw / reveal animation row
  const drawRow = document.createElement('div')
  drawRow.className = 'draw-row'

  const drawDirSelect = document.createElement('select')
  drawDirSelect.className = 'draw-dir-select'
  const DRAW_DIRS = [
    { value: 0, label: 'L → R' },
    { value: 1, label: 'R → L' },
    { value: 2, label: 'B → T' },
    { value: 3, label: 'T → B' }
  ]
  DRAW_DIRS.forEach(({ value, label }) => {
    const opt = document.createElement('option')
    opt.value = value
    opt.textContent = label
    drawDirSelect.appendChild(opt)
  })

  const drawBtn = document.createElement('button')
  drawBtn.className = 'draw-btn'
  drawBtn.textContent = '▶ Draw'
  drawBtn.title = 'Animate reveal'

  const drawResetBtn = document.createElement('button')
  drawResetBtn.className = 'draw-reset-btn'
  drawResetBtn.textContent = '↺'
  drawResetBtn.title = 'Reset reveal (show fully)'

  const drawSpeedLabel = document.createElement('label')
  drawSpeedLabel.className = 'draw-speed-label'
  drawSpeedLabel.textContent = 'Speed'

  const drawSpeedInput = document.createElement('input')
  drawSpeedInput.type = 'range'
  drawSpeedInput.className = 'draw-speed-slider'
  drawSpeedInput.min = '1'
  drawSpeedInput.max = '30'
  drawSpeedInput.step = '1'
  drawSpeedInput.value = '10'

  const drawSpeedValue = document.createElement('span')
  drawSpeedValue.className = 'draw-speed-value'
  drawSpeedValue.textContent = '10s'

  drawSpeedInput.addEventListener('input', () => {
    drawSpeedValue.textContent = drawSpeedInput.value + 's'
  })

  drawBtn.addEventListener('click', () => {
    onReveal?.(Number(drawSpeedInput.value), Number(drawDirSelect.value))
  })

  drawResetBtn.addEventListener('click', () => {
    onReveal?.(null)
  })

  drawRow.appendChild(drawDirSelect)
  drawRow.appendChild(drawBtn)
  drawRow.appendChild(drawResetBtn)
  drawRow.appendChild(drawSpeedLabel)
  drawRow.appendChild(drawSpeedInput)
  drawRow.appendChild(drawSpeedValue)
  filtersFooter.appendChild(drawRow)

  // Timelapse row
  const timelapseRow = document.createElement('div')
  timelapseRow.className = 'timelapse-row'

  const timelapseCheck = document.createElement('input')
  timelapseCheck.type = 'checkbox'
  timelapseCheck.className = 'timelapse-check'

  const timeLbl = document.createElement('span')
  timeLbl.className = 'timelapse-label'
  timeLbl.textContent = 'Timelapse every'

  const timelapseSlider = document.createElement('input')
  timelapseSlider.type = 'range'
  timelapseSlider.className = 'timelapse-slider'
  timelapseSlider.min = '0.5'
  timelapseSlider.max = '30'
  timelapseSlider.step = '0.5'
  timelapseSlider.value = '2'
  timelapseSlider.disabled = true

  const timelapseValue = document.createElement('span')
  timelapseValue.className = 'timelapse-value'
  timelapseValue.textContent = '2.0s'

  // "Reveal" toggle — when checked, each timelapse update animates the
  // transition from the old still to the new one using the draw direction + speed.
  const tlRevealCheck = document.createElement('input')
  tlRevealCheck.type = 'checkbox'
  tlRevealCheck.className = 'timelapse-reveal-check'
  tlRevealCheck.disabled = true

  const tlRevealLbl = document.createElement('label')
  tlRevealLbl.className = 'timelapse-reveal-label'
  tlRevealLbl.textContent = 'Reveal'

  function syncReveal() {
    if (tlRevealCheck.checked) {
      onTimelapseReveal?.(Number(drawSpeedInput.value), Number(drawDirSelect.value))
    } else {
      onTimelapseReveal?.(null, 0)
    }
  }

  timelapseCheck.addEventListener('change', () => {
    timelapseSlider.disabled = !timelapseCheck.checked
    tlRevealCheck.disabled  = !timelapseCheck.checked
    onTimelapse?.(timelapseCheck.checked ? Number(timelapseSlider.value) : null)
    if (!timelapseCheck.checked) onTimelapseReveal?.(null, 0)
  })
  timelapseSlider.addEventListener('input', () => {
    const val = Number(timelapseSlider.value)
    timelapseValue.textContent = val.toFixed(1) + 's'
    if (timelapseCheck.checked) onTimelapse?.(val)
  })
  tlRevealCheck.addEventListener('change', syncReveal)

  // When draw controls change, keep timelapse reveal settings in sync
  drawSpeedInput.addEventListener('input', () => {
    if (tlRevealCheck.checked) onTimelapseReveal?.(Number(drawSpeedInput.value), Number(drawDirSelect.value))
  })
  drawDirSelect.addEventListener('change', () => {
    if (tlRevealCheck.checked) onTimelapseReveal?.(Number(drawSpeedInput.value), Number(drawDirSelect.value))
  })

  timelapseRow.appendChild(timelapseCheck)
  timelapseRow.appendChild(timeLbl)
  timelapseRow.appendChild(timelapseSlider)
  timelapseRow.appendChild(timelapseValue)
  timelapseRow.appendChild(tlRevealCheck)
  timelapseRow.appendChild(tlRevealLbl)
  filtersFooter.appendChild(timelapseRow)

  // Gray background toggle
  const blackBgRow = document.createElement('label')
  blackBgRow.className = 'black-bg-row' + (blackBg ? ' active' : '')
  const blackBgCheck = document.createElement('input')
  blackBgCheck.type = 'checkbox'
  blackBgCheck.checked = blackBg
  blackBgRow.appendChild(blackBgCheck)
  blackBgRow.appendChild(Object.assign(document.createElement('span'), { textContent: 'Gray background (anti-ghosting)' }))
  filtersFooter.appendChild(blackBgRow)

  blackBgCheck.addEventListener('change', () => {
    blackBg = blackBgCheck.checked
    blackBgRow.classList.toggle('active', blackBg)
    onBlackBgChange?.(blackBg)
    scheduleSave()
  })

  // Domain exclusion row
  const excludeRow = document.createElement('label')
  excludeRow.className = 'domain-exclude-row' + (domainExcluded ? ' active' : '')
  const excludeCheck = document.createElement('input')
  excludeCheck.type = 'checkbox'
  excludeCheck.checked = domainExcluded
  const excludeLabel = document.createElement('span')
  excludeLabel.textContent = `Disable on ${location.hostname}`
  excludeRow.appendChild(excludeCheck)
  excludeRow.appendChild(excludeLabel)
  filtersFooter.appendChild(excludeRow)

  excludeCheck.addEventListener('change', () => {
    const excluded = excludeCheck.checked
    excludeRow.classList.toggle('active', excluded)
    saveDomainExcluded(excluded)
    onExcludeChange?.(excluded)
  })

  filtersView.appendChild(filtersFooter)

  // ══════════════════════════════════════════════════════════════════════════
  //  VIEW: Recipes list
  // ══════════════════════════════════════════════════════════════════════════
  const recipesView = document.createElement('div')
  recipesView.id = 'recipes-view'
  panel.appendChild(recipesView)

  const recipesViewHeader = document.createElement('div')
  recipesViewHeader.className = 'view-header'
  const recipesBackBtn = document.createElement('button')
  recipesBackBtn.className = 'view-back-btn'
  recipesBackBtn.textContent = '←'
  recipesBackBtn.title = 'Back to filters'
  const recipesViewTitle = document.createElement('h3')
  recipesViewTitle.className = 'view-title'
  recipesViewTitle.textContent = 'Recipes'
  recipesViewHeader.appendChild(recipesBackBtn)
  recipesViewHeader.appendChild(recipesViewTitle)
  recipesView.appendChild(recipesViewHeader)

  const recipesBody = document.createElement('div')
  recipesView.appendChild(recipesBody)

  // ══════════════════════════════════════════════════════════════════════════
  //  VIEW: Recipe Edit
  // ══════════════════════════════════════════════════════════════════════════
  const recipeEditView = document.createElement('div')
  recipeEditView.id = 'recipe-edit-view'
  panel.appendChild(recipeEditView)

  const recipeEditHeader = document.createElement('div')
  recipeEditHeader.className = 'recipe-edit-header'

  const recipeEditBackBtn = document.createElement('button')
  recipeEditBackBtn.className = 'view-back-btn'
  recipeEditBackBtn.textContent = '←'
  recipeEditBackBtn.title = 'Cancel'

  const recipeEditNameInput = document.createElement('input')
  recipeEditNameInput.type = 'text'
  recipeEditNameInput.className = 'recipe-edit-name'
  recipeEditNameInput.placeholder = 'Recipe name\u2026'

  const recipeEditSaveBtn = document.createElement('button')
  recipeEditSaveBtn.className = 'recipe-edit-save-btn'
  recipeEditSaveBtn.textContent = '✓ Save'

  const recipeEditPaletteBtn = document.createElement('button')
  recipeEditPaletteBtn.className = 'header-btn'
  recipeEditPaletteBtn.textContent = '🎛'
  recipeEditPaletteBtn.title = 'Toggle filter palette'

  recipeEditHeader.appendChild(recipeEditBackBtn)
  recipeEditHeader.appendChild(recipeEditNameInput)
  recipeEditHeader.appendChild(recipeEditSaveBtn)
  recipeEditHeader.appendChild(recipeEditPaletteBtn)
  recipeEditView.appendChild(recipeEditHeader)

  const recipeEditBody = document.createElement('div')
  recipeEditBody.className = 'recipe-edit-body'
  recipeEditView.appendChild(recipeEditBody)

  // Body-level fallback so palette drops in row gaps still land
  recipeEditBody.addEventListener('dragover', (e) => {
    if (!editDragSrc) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy' }
  })
  recipeEditBody.addEventListener('drop', (e) => {
    if (!editDragSrc) { e.preventDefault(); handlePaletteDrop(e, null) }
  })

  const recipeEditFooter = document.createElement('div')
  recipeEditFooter.className = 'recipe-edit-footer'
  const editBlackBgRow = document.createElement('label')
  editBlackBgRow.className = 'black-bg-row'
  const editBlackBgCheck = document.createElement('input')
  editBlackBgCheck.type = 'checkbox'
  editBlackBgRow.appendChild(editBlackBgCheck)
  editBlackBgRow.appendChild(Object.assign(document.createElement('span'), { textContent: 'Gray background (anti-ghosting)' }))
  recipeEditFooter.appendChild(editBlackBgRow)
  recipeEditView.appendChild(recipeEditFooter)

  editBlackBgCheck.addEventListener('change', () => {
    blackBg = editBlackBgCheck.checked
    editBlackBgRow.classList.toggle('active', blackBg)
    onBlackBgChange?.(blackBg)
    scheduleSave()
  })

  // ══════════════════════════════════════════════════════════════════════════
  //  NAVIGATION state
  // ══════════════════════════════════════════════════════════════════════════
  let editSavedItems = null
  let editSavedBlackBg = false
  let editingRecipeIdx = -1  // -1 = new recipe
  let editDragSrc = null     // item reference for reorder within edit view
  let editDragModeEnabled = false
  let paletteDragId = null   // filter id being dragged from palette

  function showFiltersView() {
    filtersView.style.display = ''
    recipesView.classList.remove('open')
    recipeEditView.classList.remove('open')
    hidePalette()
  }

  function showRecipesView() {
    filtersView.style.display = 'none'
    recipesView.classList.add('open')
    recipeEditView.classList.remove('open')
    hidePalette()
    renderRecipes()
  }

  function showRecipeEditView(recipeOrNull) {
    // Backup current live session
    editSavedItems = items.map((it) => ({ ...it, params: { ...it.params } }))
    editSavedBlackBg = blackBg

    if (recipeOrNull === null) {
      // New recipe: start blank
      editingRecipeIdx = -1
      recipeEditNameInput.value = ''
      items = FILTER_DEFS.map((def) => ({
        def,
        enabled: false,
        params: Object.fromEntries(def.params.map((p) => [p.key, p.default]))
      }))
      blackBg = false
    } else {
      // Edit existing: load recipe into items
      editingRecipeIdx = recipes.indexOf(recipeOrNull)
      recipeEditNameInput.value = recipeOrNull.name ?? ''
      items = restoreItemsFromFilters(recipeOrNull.filters ?? [])
      blackBg = recipeOrNull.blackBg ?? false
    }

    editBlackBgCheck.checked = blackBg
    editBlackBgRow.classList.toggle('active', blackBg)
    onBlackBgChange?.(blackBg)

    filtersView.style.display = 'none'
    recipesView.classList.remove('open')
    recipeEditView.classList.add('open')

    renderEditRows()
    emit()
    renderPalette()
    showPalette()
  }

  function cancelEdit() {
    items = editSavedItems
    blackBg = editSavedBlackBg
    blackBgCheck.checked = blackBg
    blackBgRow.classList.toggle('active', blackBg)
    onBlackBgChange?.(blackBg)
    renderRows()
    emit()
    showRecipesView()
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  Drag mode (Filters view)
  // ══════════════════════════════════════════════════════════════════════════
  let dragModeEnabled = false
  dragModeBtn.addEventListener('click', () => {
    dragModeEnabled = !dragModeEnabled
    dragModeBtn.classList.toggle('active', dragModeEnabled)
    rowsContainer.classList.toggle('drag-active', dragModeEnabled)
    rowsContainer.querySelectorAll('.filter-row').forEach((row) => {
      row.draggable = dragModeEnabled
    })
  })

  filtersAddBtn.addEventListener('click', () => {
    if (palettePanel.classList.contains('open')) hidePalette()
    else { renderPalette(); showPalette() }
  })

  // ══════════════════════════════════════════════════════════════════════════
  //  RENDER: Filters view rows
  // ══════════════════════════════════════════════════════════════════════════

  function renderRows() {
    rowsContainer.innerHTML = ''
    const enabledItems = items.filter((it) => it.enabled)

    if (enabledItems.length === 0) {
      const dropZone = document.createElement('div')
      dropZone.className = 'recipe-edit-drop-zone'
      dropZone.textContent = 'Click 🎛 to add a filter'
      dropZone.addEventListener('dragover', (e) => {
        e.preventDefault(); dropZone.classList.add('drag-over')
      })
      dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'))
      dropZone.addEventListener('drop', (e) => {
        e.preventDefault(); dropZone.classList.remove('drag-over'); handlePaletteDrop(e, null)
      })
      rowsContainer.appendChild(dropZone)
      return
    }

    let filtersDragSrc = null

    enabledItems.forEach((item) => {
      const { def } = item
      const row = document.createElement('div')
      row.className = 'filter-row'
      row.draggable = dragModeEnabled

      row.addEventListener('dragstart', (e) => {
        filtersDragSrc = item
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', '')
        setTimeout(() => row.classList.add('dragging'), 0)
      })
      row.addEventListener('dragend', () => {
        row.classList.remove('dragging')
        rowsContainer.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'))
        filtersDragSrc = null
      })
      row.addEventListener('dragover', (e) => {
        e.preventDefault()
        e.stopPropagation()
        if (filtersDragSrc && filtersDragSrc !== item) {
          rowsContainer.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'))
          row.classList.add('drag-over')
        }
      })
      row.addEventListener('drop', (e) => {
        e.preventDefault()
        e.stopPropagation()
        row.classList.remove('drag-over')
        if (filtersDragSrc && filtersDragSrc !== item) {
          items.splice(items.indexOf(filtersDragSrc), 1)
          items.splice(items.indexOf(item), 0, filtersDragSrc)
          filtersDragSrc = null
          renderRows()
          emit()
        } else if (!filtersDragSrc) {
          handlePaletteDrop(e, item)
        }
      })

      const header = document.createElement('div')
      header.className = 'filter-header'

      const grip = document.createElement('span')
      grip.className = 'drag-grip'
      grip.textContent = '⠿'
      grip.title = 'Drag to reorder'

      const lbl = document.createElement('span')
      lbl.className = 'filter-label'
      lbl.textContent = def.label

      const removeBtn = document.createElement('button')
      removeBtn.className = 'edit-filter-remove'
      removeBtn.textContent = '×'
      removeBtn.title = 'Remove filter'
      removeBtn.addEventListener('mousedown', (e) => e.stopPropagation())
      removeBtn.addEventListener('click', () => {
        item.enabled = false
        renderRows()
        renderPalette()
        emit()
      })

      header.appendChild(grip)
      header.appendChild(lbl)
      header.appendChild(removeBtn)
      row.appendChild(header)
      row.appendChild(buildParamRows(item, () => emit(), 'fv'))
      rowsContainer.appendChild(row)
    })

    // Drop zone at end for adding more filters
    const endZone = document.createElement('div')
    endZone.className = 'recipe-edit-drop-zone'
    endZone.textContent = '+ Drop filter here'
    endZone.addEventListener('dragover', (e) => {
      if (!filtersDragSrc) { e.preventDefault(); endZone.classList.add('drag-over') }
    })
    endZone.addEventListener('dragleave', () => endZone.classList.remove('drag-over'))
    endZone.addEventListener('drop', (e) => {
      e.preventDefault(); endZone.classList.remove('drag-over')
      if (!filtersDragSrc) handlePaletteDrop(e, null)
    })
    rowsContainer.appendChild(endZone)
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  RENDER: Recipes list
  // ══════════════════════════════════════════════════════════════════════════
  function renderRecipes() {
    recipesBody.innerHTML = ''
    const pageRecipes = recipes.filter((r) => r.url === currentPageUrl)
    const globalRecipes = recipes.filter((r) => r.url === null)

    if (pageRecipes.length === 0 && globalRecipes.length === 0) {
      recipesBody.appendChild(Object.assign(document.createElement('div'), {
        className: 'recipes-empty',
        textContent: 'No recipes yet. Save one from the Filters view.'
      }))
    }

    function renderGroup(label, list) {
      if (list.length === 0) return
      const groupLabel = document.createElement('div')
      groupLabel.className = 'recipes-group-label'
      groupLabel.textContent = label
      recipesBody.appendChild(groupLabel)

      list.forEach((recipe) => {
        const idx = recipes.indexOf(recipe)
        const card = document.createElement('div')
        card.className = 'recipe-card'

        // Top row: name + actions
        const top = document.createElement('div')
        top.className = 'recipe-card-top'

        const nameEl = document.createElement('span')
        nameEl.className = 'recipe-card-name'
        nameEl.textContent = recipe.name
        nameEl.title = recipe.name

        const actions = document.createElement('div')
        actions.className = 'recipe-card-actions'

        const applyBtn = document.createElement('button')
        applyBtn.className = 'recipe-action-btn'
        applyBtn.textContent = '▶'
        applyBtn.title = 'Apply recipe'
        applyBtn.addEventListener('click', () => applyRecipe(recipe))

        const editBtn = document.createElement('button')
        editBtn.className = 'recipe-action-btn'
        editBtn.textContent = '✏'
        editBtn.title = 'Edit recipe'
        editBtn.addEventListener('click', () => showRecipeEditView(recipe))

        const deleteBtn = document.createElement('button')
        deleteBtn.className = 'recipe-action-btn delete'
        deleteBtn.textContent = '×'
        deleteBtn.title = 'Delete recipe'
        deleteBtn.addEventListener('click', () => {
          recipes.splice(idx, 1)
          saveRecipes(recipes)
          renderRecipes()
        })

        actions.appendChild(applyBtn)
        actions.appendChild(editBtn)
        if (recipe.url !== null) {
          const promoteBtn = document.createElement('button')
          promoteBtn.className = 'recipe-action-btn'
          promoteBtn.textContent = '↑'
          promoteBtn.title = 'Make global'
          promoteBtn.addEventListener('click', () => {
            recipes[idx] = { ...recipe, url: null }
            saveRecipes(recipes)
            renderRecipes()
          })
          actions.appendChild(promoteBtn)
        }
        actions.appendChild(deleteBtn)

        top.appendChild(nameEl)
        top.appendChild(actions)
        card.appendChild(top)

        // Chips: only enabled filters
        const chips = document.createElement('div')
        chips.className = 'recipe-chips'
        const enabledFilters = (recipe.filters ?? []).filter((f) => f.enabled ?? true)
        if (enabledFilters.length === 0) {
          chips.appendChild(Object.assign(document.createElement('span'), {
            className: 'recipe-no-filters',
            textContent: 'no active filters'
          }))
        } else {
          const defMap = Object.fromEntries(FILTER_DEFS.map((d) => [d.id, d]))
          enabledFilters.forEach((f) => {
            const def = defMap[f.id]
            if (!def) return
            const chip = document.createElement('span')
            chip.className = 'recipe-chip'
            chip.textContent = def.label
            chips.appendChild(chip)
          })
        }
        card.appendChild(chips)
        recipesBody.appendChild(card)
      })
    }

    renderGroup('This page', pageRecipes)
    renderGroup('Global', globalRecipes)

    // New recipe button
    const newBtn = document.createElement('button')
    newBtn.className = 'recipes-new-btn'
    newBtn.textContent = '+ New Recipe'
    newBtn.addEventListener('click', () => showRecipeEditView(null))
    recipesBody.appendChild(newBtn)
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  RENDER: Recipe Edit rows
  // ══════════════════════════════════════════════════════════════════════════
  function renderEditRows() {
    recipeEditBody.innerHTML = ''
    const enabledItems = items.filter((it) => it.enabled)

    if (enabledItems.length === 0) {
      const dropZone = document.createElement('div')
      dropZone.className = 'recipe-edit-drop-zone'
      dropZone.textContent = 'Drag a filter here to add it'
      dropZone.addEventListener('dragover', (e) => {
        e.preventDefault()
        dropZone.classList.add('drag-over')
      })
      dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'))
      dropZone.addEventListener('drop', (e) => {
        e.preventDefault()
        dropZone.classList.remove('drag-over')
        handlePaletteDrop(e, null)
      })
      recipeEditBody.appendChild(dropZone)
      return
    }

    enabledItems.forEach((item) => {
      const row = document.createElement('div')
      row.className = 'edit-filter-row'
      row.draggable = true

      row.addEventListener('dragstart', (e) => {
        editDragSrc = item
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', '')  // needed for Firefox
        setTimeout(() => row.classList.add('dragging'), 0)
      })
      row.addEventListener('dragend', () => {
        row.classList.remove('dragging')
        recipeEditBody.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'))
        editDragSrc = null
      })
      row.addEventListener('dragover', (e) => {
        e.preventDefault()
        e.stopPropagation()
        if (editDragSrc && editDragSrc !== item) {
          recipeEditBody.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'))
          row.classList.add('drag-over')
        }
      })
      row.addEventListener('drop', (e) => {
        e.preventDefault()
        e.stopPropagation()
        row.classList.remove('drag-over')
        if (editDragSrc && editDragSrc !== item) {
          // Reorder within items
          const srcIdx = items.indexOf(editDragSrc)
          const dstIdx = items.indexOf(item)
          items.splice(srcIdx, 1)
          items.splice(items.indexOf(item), 0, editDragSrc)
          editDragSrc = null
          renderEditRows()
          emit()
        } else if (!editDragSrc) {
          // Palette drop onto existing row (insert before)
          handlePaletteDrop(e, item)
        }
      })

      const header = document.createElement('div')
      header.className = 'edit-filter-header'

      const grip = document.createElement('span')
      grip.className = 'drag-grip'
      grip.textContent = '⠿'

      const lbl = document.createElement('span')
      lbl.className = 'edit-filter-label'
      lbl.textContent = item.def.label

      const removeBtn = document.createElement('button')
      removeBtn.className = 'edit-filter-remove'
      removeBtn.textContent = '×'
      removeBtn.title = 'Remove from recipe'
      removeBtn.addEventListener('mousedown', (e) => e.stopPropagation())
      removeBtn.addEventListener('click', () => {
        item.enabled = false
        renderEditRows()
        renderPalette()
        emit()
      })

      header.appendChild(grip)
      header.appendChild(lbl)
      header.appendChild(removeBtn)
      row.appendChild(header)
      row.appendChild(buildParamRows(item, () => emit(), 'ev'))
      recipeEditBody.appendChild(row)
    })

    // Drop zone at the end for adding new filters
    const endZone = document.createElement('div')
    endZone.className = 'recipe-edit-drop-zone'
    endZone.textContent = '+ Drop filter here'
    endZone.addEventListener('dragover', (e) => {
      if (!editDragSrc) { e.preventDefault(); endZone.classList.add('drag-over') }
    })
    endZone.addEventListener('dragleave', () => endZone.classList.remove('drag-over'))
    endZone.addEventListener('drop', (e) => {
      e.preventDefault()
      endZone.classList.remove('drag-over')
      if (!editDragSrc) handlePaletteDrop(e, null)
    })
    recipeEditBody.appendChild(endZone)
  }

  function handlePaletteDrop(e, beforeItem) {
    const filterId = paletteDragId || e.dataTransfer.getData('text/plain')
    paletteDragId = null
    if (!filterId) return
    const item = items.find((it) => it.def.id === filterId)
    if (!item || item.enabled) return
    item.enabled = true
    item.params = Object.fromEntries(item.def.params.map((p) => [p.key, p.default]))
    if (beforeItem) {
      // Move item to just before beforeItem in the items array
      items.splice(items.indexOf(item), 1)
      items.splice(items.indexOf(beforeItem), 0, item)
    }
    if (recipeEditView.classList.contains('open')) renderEditRows()
    else renderRows()
    renderPalette()
    emit()
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  Apply recipe (from Recipes list)
  // ══════════════════════════════════════════════════════════════════════════
  function applyRecipe(recipe) {
    blackBg = recipe.blackBg ?? false
    blackBgCheck.checked = blackBg
    blackBgRow.classList.toggle('active', blackBg)
    onBlackBgChange?.(blackBg)
    items = restoreItemsFromFilters(recipe.filters ?? [])
    renderRows()
    emit()
  }

  function restoreItemsFromFilters(savedFilters) {
    const defMap = Object.fromEntries(FILTER_DEFS.map((d) => [d.id, d]))
    const reordered = savedFilters
      .filter((s) => defMap[s.id])
      .map((s) => ({
        def: defMap[s.id],
        enabled: s.enabled ?? true,  // new recipes omit 'enabled'; old ones may have it
        params: { ...Object.fromEntries(defMap[s.id].params.map((p) => [p.key, p.default])), ...s.params }
      }))
    const savedIds = new Set(savedFilters.map((s) => s.id))
    for (const def of FILTER_DEFS) {
      if (!savedIds.has(def.id)) {
        reordered.push({ def, enabled: false, params: Object.fromEntries(def.params.map((p) => [p.key, p.default])) })
      }
    }
    return reordered
  }

  // ══════════════════════════════════════════════════════════════════════════
  //  Event handlers
  // ══════════════════════════════════════════════════════════════════════════
  recipesNavBtn.addEventListener('click', showRecipesView)
  recipesBackBtn.addEventListener('click', showFiltersView)
  recipeEditBackBtn.addEventListener('click', cancelEdit)

  recipeEditPaletteBtn.addEventListener('click', () => {
    if (palettePanel.classList.contains('open')) hidePalette()
    else showPalette()
  })

  recipeEditSaveBtn.addEventListener('click', () => {
    const name = recipeEditNameInput.value.trim()
    if (!name) { recipeEditNameInput.focus(); return }
    const snapshot = {
      name,
      filters: items.filter((it) => it.enabled).map((it) => ({ id: it.def.id, params: { ...it.params } })),
      blackBg,
      url: editingRecipeIdx === -1 ? currentPageUrl : (recipes[editingRecipeIdx]?.url ?? currentPageUrl)
    }
    if (editingRecipeIdx === -1) {
      recipes.push(snapshot)
    } else {
      recipes[editingRecipeIdx] = snapshot
    }
    saveRecipes(recipes)
    scheduleSave()
    showRecipesView()
  })

  // Save-as-recipe from Filters view
  saveRecipeBtn.addEventListener('click', () => {
    const name = saveRecipeInput.value.trim()
    if (!name) return
    recipes.push({
      name,
      filters: items.filter((it) => it.enabled).map((it) => ({ id: it.def.id, params: { ...it.params } })),
      blackBg,
      url: saveRecipeGlobalCheck.checked ? null : currentPageUrl
    })
    saveRecipes(recipes)
    saveRecipeInput.value = ''
  })

  saveRecipeInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveRecipeBtn.click()
    e.stopPropagation()
  })

  recipeEditNameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') recipeEditSaveBtn.click()
    e.stopPropagation()
  })

  // ══════════════════════════════════════════════════════════════════════════
  //  Init
  // ══════════════════════════════════════════════════════════════════════════
  renderRows()
  emit()
  onBlackBgChange?.(blackBg)

  function setVisible(v) {
    host.style.display = v ? '' : 'none'
    if (!v) hidePalette()
  }

  return { setVisible }
}
