import { iconCacheDB } from '../helper'
import { isFirefox } from './browser'
import { isURL } from './url'

// Icons are keyed by domain but asked for per row, so every lookup is memoised per
// domain: one store read, one resolve, and one object URL no matter how many rows share
// a site. All of it lives as long as the page that imported this module.
let cacheRows = null
const objectUrls = new Map()
const iconByDomain = new Map()

function loadCacheRows() {
  if (!cacheRows) {
    cacheRows = iconCacheDB
      .getAll()
      .then((all) => new Map(all.map((row) => [row.domain, row])))
      .catch(() => new Map())
  }
  return cacheRows
}

function dropObjectUrl(domain) {
  const src = objectUrls.get(domain)
  if (src) {
    URL.revokeObjectURL(src)
    objectUrls.delete(domain)
  }
}

/**
 * Drop everything held in memory. Pair with iconCacheDB.clear().
 */
export function resetIconCache() {
  for (const domain of [...objectUrls.keys()]) dropObjectUrl(domain)
  iconByDomain.clear()
  cacheRows = null
}

async function getCachedIcon(domain) {
  try {
    const rows = await loadCacheRows()
    const cached = rows.get(domain)
    if (!cached) return null

    if (Date.now() - cached.timestamp > cached.ttl) {
      rows.delete(domain)
      dropObjectUrl(domain)
      await iconCacheDB.delete(cached.id)
      return null
    }

    // Firefox entries are already data URLs; Chrome entries are raw bytes.
    if (typeof cached.data === 'string') return cached.data

    if (!objectUrls.has(domain)) {
      objectUrls.set(domain, URL.createObjectURL(new Blob([cached.data], { type: 'image/png' })))
    }
    return objectUrls.get(domain)
  } catch {
    return null
  }
}

const ONE_MONTH = 30 * 24 * 60 * 60 * 1000

/**
 * Upsert an icon for a domain. `domainIndex` is unique, so an existing row has to be
 * replaced by id rather than added again.
 */
async function putCachedIcon(domain, data, ttl = ONE_MONTH) {
  try {
    await iconCacheDB.open()
    const existing = await iconCacheDB.getByIndex(domain)
    const record = { domain, data, timestamp: Date.now(), ttl }

    if (existing) {
      record.id = existing.id
      await iconCacheDB.update(record)
    } else {
      record.id = await iconCacheDB.add(record)
    }

    if (cacheRows) (await cacheRows).set(domain, record)
    dropObjectUrl(domain)
  } catch {
    // Silently fail
  }
}

async function setCachedIcon(domain, blobData, ttl = ONE_MONTH) {
  try {
    await putCachedIcon(domain, await blobData.arrayBuffer(), ttl)
  } catch {
    // Silently fail
  }
}

/* tabs */
export function saveTabs() {
  chrome.tabs.query(
    {
      currentWindow: true,
    },
    (tabs) => {
      const res = tabs.reduce((pre, tab) => {
        if (tab.title && tab.url) {
          pre.push({ title: tab.title, url: tab.url })
        }
        return pre
      }, [])
      const link = document.createElement('a')
      link.href = `data:text/json;charset=utf-8,${encodeURIComponent(JSON.stringify(res))}`
      link.download = `${tabs[0].title}.json`
      link.click()
    },
  )
}

export function getCurrentWindowTabs(highlighted = false) {
  return new Promise((resolve, reject) => {
    chrome.tabs.query(
      {
        highlighted: highlighted ? true : undefined,
        active: highlighted ? undefined : true,
        currentWindow: true,
      },
      (tabs) => {
        if (tabs) {
          resolve(tabs)
        } else {
          reject(new Error('[tabs] No tabs found'))
        }
      },
    )
  })
}

export async function getCurrentTab() {
  const tabs = await getCurrentWindowTabs(false)
  return tabs[0]
}

/**
 *
 * @param url tabs to open
 */
export function createTabs(urls) {
  chrome.tabs.query(
    {
      active: true,
      currentWindow: true,
    },
    (tabs) => {
      const currentTab = tabs[0]

      urls.forEach((url, index) => {
        if (url) {
          chrome.tabs.create({
            active: false,
            openerTabId: currentTab.id,
            index: currentTab.index + index + 1,
            url,
          })
        }
      })
    },
  )
}

/**
 *
 * @param url tab to open
 * @param active new tab is focused if active = true
 */
export function createTab(url, active = false, incognito = false) {
  if (incognito) {
    chrome.windows.create({ url, incognito, focused: true })
    return
  }
  chrome.tabs.query(
    {
      active: true,
      currentWindow: true,
    },
    (tabs) => {
      const currentTab = tabs[0]
      chrome.tabs.create({
        active,
        openerTabId: currentTab.id,
        index: currentTab.index + 1,
        url: url ?? currentTab.url,
      })
    },
  )
}

/**
 * Duplicate current tab
 */
export function dublicateTab() {
  createTab('')
}

/**
 *
 * @param text selected text
 * @param command
 */
export function openUrlOrText(text, active = false) {
  const url = isURL(text) ? text : `https://www.google.com/search?q=${text}`
  createTab(url, active)
}

/**
 * Load new url in current tab
 */
export function updateUrl(url) {
  chrome.tabs.update({
    url,
  })
}

/**
 * Remote favicon service, used as a fallback when a tab carries no icon of its own.
 */
export function s2IconUrl(url) {
  try {
    return `https://www.google.com/s2/favicons?sz=64&domain=${new URL(url).host}`
  } catch {
    return ''
  }
}

async function resolveIcon(domain) {
  const iconUrl = `https://www.google.com/s2/favicons?sz=64&domain=${domain}`
  try {
    const cached = await getCachedIcon(domain)
    if (cached) return cached

    // Firefox seeds the cache from the tab's own favicon, so there is nothing worth
    // fetching here — an uncached domain just falls back to the remote icon.
    if (isFirefox()) return iconUrl

    const response = await fetch(iconUrl, { mode: 'no-cors' })
    if (!response.ok) return iconUrl

    await setCachedIcon(domain, await response.blob())
    return (await getCachedIcon(domain)) || iconUrl
  } catch (error) {
    console.error('fail to get icon', error)
    return iconUrl
  }
}

export function getIcon(url) {
  let domain
  try {
    domain = new URL(url).host
  } catch {
    return Promise.resolve('')
  }

  if (!iconByDomain.has(domain)) iconByDomain.set(domain, resolveIcon(domain))
  return iconByDomain.get(domain)
}

export function savableUrl(url) {
  if (typeof url !== 'string') return null
  if (url.startsWith('about:reader?')) {
    try {
      url = new URL(url).searchParams.get('url') ?? ''
    } catch {
      return null
    }
  }
  return /^https?:\/\//.test(url) ? url : null
}

const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'gbraid',
  'wbraid',
  'msclkid',
  'yclid',
  'igshid',
  'mc_cid',
  'mc_eid',
  '_hsenc',
  '_hsmi',
  'mkt_tok',
  'ref_src',
])

const isTracking = (pair) => {
  let key = pair.split('=')[0]
  try {
    key = decodeURIComponent(key)
  } catch {
    return false
  }
  key = key.toLowerCase()
  return key.startsWith('utm_') || TRACKING_PARAMS.has(key)
}

export function cleanUrl(url) {
  const match = url.match(/^([^?#]*)\?([^#]*)(#.*)?$/)
  if (!match) return url
  const [, base, query, hash = ''] = match
  const pairs = query.split('&')
  const kept = pairs.filter((pair) => !isTracking(pair))
  if (kept.length === pairs.length) return url
  return `${base}${kept.length ? `?${kept.join('&')}` : ''}${hash}`
}

export function urlVariants(url) {
  const savable = savableUrl(url)
  if (!savable) return []
  const clean = cleanUrl(savable)
  return clean === savable ? [savable] : [clean, savable]
}

export function isTabValid(tab) {
  return Boolean(savableUrl(tab.url) && tab.title)
}

export function parseTabInfo(tab) {
  return {
    url: urlVariants(tab.url)[0] ?? tab.url ?? '',
    title: tab.title ?? '',
    date: Date.now(),
    id: tab.id,
  }
}

/**
 * Firefox exposes the favicon on the tab itself, usually as a base64 data URL. Seed the
 * icon cache with it so rendering never has to fetch a remote icon for these domains.
 * Chrome leaves `favIconUrl` unset here and keeps populating the cache from `getIcon`.
 */
async function cacheTabIcons(tabs) {
  if (!isFirefox()) return

  const seen = new Set()
  for (const tab of tabs) {
    if (!tab.favIconUrl) continue

    let domain
    try {
      domain = new URL(tab.url).host
    } catch {
      continue
    }
    if (seen.has(domain)) continue

    seen.add(domain)
    await putCachedIcon(domain, tab.favIconUrl)
  }
}

export async function getCurrentWindowTabsInfo(highlighted, { everyTab = false } = {}) {
  const all = everyTab
    ? ((await chrome.tabs.query({ currentWindow: true })) ?? []).filter((tab) => !tab.pinned)
    : await getCurrentWindowTabs(highlighted)
  const tabs = all.filter(isTabValid)
  await cacheTabIcons(tabs)
  return {
    tabs: tabs.map(parseTabInfo),
    skipped: all.filter((tab) => !isTabValid(tab)).map(parseTabInfo),
  }
}
