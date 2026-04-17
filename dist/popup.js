const ENABLED_KEY = 'streamizer:enabled'

const globalToggle = document.getElementById('global-toggle')
const domainToggle = document.getElementById('domain-toggle')
const domainRow = document.getElementById('domain-row')
const hostnameEl = document.getElementById('hostname')

// --- Global toggle ---
chrome.storage.local.get(ENABLED_KEY, (result) => {
  globalToggle.checked = result[ENABLED_KEY] !== false
})

globalToggle.addEventListener('change', () => {
  chrome.storage.local.set({ [ENABLED_KEY]: globalToggle.checked })
})

// --- Domain exclusion toggle ---
// Uses activeTab permission to read the current tab's URL
chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  const tab = tabs[0]
  if (!tab?.url) return

  let origin
  try {
    origin = new URL(tab.url).origin
  } catch {
    return // not a normal http/https page
  }

  // Don't show the domain section for extension pages / new tab / etc.
  if (!origin.startsWith('http')) return

  const hostname = new URL(tab.url).hostname
  hostnameEl.textContent = hostname

  const domainKey = 'streamizer:exclude:' + origin

  chrome.storage.local.get(domainKey, (result) => {
    const excluded = result[domainKey] === true
    domainToggle.checked = excluded
    domainRow.classList.toggle('active', excluded)
  })

  domainToggle.addEventListener('change', () => {
    const excluded = domainToggle.checked
    domainRow.classList.toggle('active', excluded)
    chrome.storage.local.set({ [domainKey]: excluded })
  })
})
