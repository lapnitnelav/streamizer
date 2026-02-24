// Settings are stored per origin+pathname, ignoring query strings.
// Key format: "streamizer:https://www.twitch.tv/streamer"

function urlKey() {
  return 'streamizer:' + location.origin + location.pathname
}

export async function loadSettings() {
  const key = urlKey()
  const result = await chrome.storage.local.get(key)
  return result[key] ?? null
}

export function saveSettings(data) {
  chrome.storage.local.set({ [urlKey()]: data })
}

// Domain exclusion — keyed by origin only (applies to all paths on the domain).
// Key format: "streamizer:exclude:https://www.twitch.tv"

function domainKey() {
  return 'streamizer:exclude:' + location.origin
}

export async function loadDomainExcluded() {
  const key = domainKey()
  const result = await chrome.storage.local.get(key)
  return result[key] === true
}

export function saveDomainExcluded(excluded) {
  chrome.storage.local.set({ [domainKey()]: excluded })
}

// Recipes — global list of named presets.
// Each entry: { name, filters, blackBg, url }
//   url = null       → global recipe (shown on all pages)
//   url = origin+path → URL-specific recipe

const RECIPES_KEY = 'streamizer:recipes'

export async function loadRecipes() {
  const result = await chrome.storage.local.get(RECIPES_KEY)
  return result[RECIPES_KEY] ?? []
}

export function saveRecipes(recipes) {
  chrome.storage.local.set({ [RECIPES_KEY]: recipes })
}
