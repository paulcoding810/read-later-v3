import Fuse from 'fuse.js'
import { groupDB, readLaterDB } from '../helper'
import { setBadge, setBadgeBackground } from '../utils/badge'
import { BADGE_DEFAULT, BADGE_DUPLICATE, BADGE_SAVED, BADGE_SKIPPED } from '../utils/colors'
import { isFirefox } from '../utils/browser'
import { excludeTerms, splitQuery } from '../utils/search'
import { normalizeTags, tagCounts } from '../utils/tags'
import { cleanUrl, createTab, getCurrentWindowTabsInfo, urlVariants } from '../utils/tabs'
import devDB from './devdb'
import { commands, messages } from './message'

const isProd = import.meta.env.PROD
const WINDOWS_FIREFOX_SHORTCUT_WARNING_PAGE = 'shortcut-warning.html'

const fuseOptions = { keys: ['title', 'url', 'tags'], threshold: 0.4, useExtendedSearch: true }

// Rows live in memory so searching never re-reads the store. Fuse gets its own array
// so the two containers can't alias; the row objects inside are shared.
let rows = []
let fuse = new Fuse([], fuseOptions)

async function initFuse() {
  rows = await readLaterDB.getAll()
  fuse = new Fuse(rows.slice(), fuseOptions)
}

function indexAdd(tab) {
  rows.push(tab)
  fuse.add(tab)
}

function indexRemove(id) {
  rows = rows.filter((row) => row.id !== id)
  fuse.remove((row) => row.id === id)
}

function indexRestore(restored) {
  rows = [...rows, ...restored].sort((a, b) => a.id - b.id)
  fuse.setCollection(rows.slice())
}

function indexUpdate(tab) {
  rows = rows.map((row) => (row.id === tab.id ? tab : row))
  fuse.remove((row) => row.id === tab.id)
  fuse.add(tab)
}

function logError(err) {
  console.log('onError', err)
}

async function isWindows() {
  const platformInfo = await new Promise((resolve) => {
    chrome.runtime.getPlatformInfo(resolve)
  })
  return platformInfo.os === 'win'
}

async function openWindowsFirefoxShortcutWarning() {
  if (!isFirefox() || !(await isWindows())) return

  await new Promise((resolve) => {
    chrome.tabs.create(
      {
        url: chrome.runtime.getURL(WINDOWS_FIREFOX_SHORTCUT_WARNING_PAGE),
        active: true,
      },
      () => {
        const error = chrome.runtime.lastError
        if (error) {
          console.warn('Unable to open Windows Firefox shortcut warning:', error)
        }
        resolve()
      },
    )
  })
}

const showCount = async () => {
  setBadge(String(await readLaterDB.count()))
}

async function repaintSavedBadges() {
  await whenReady()
  const saved = new Set(rows.map((row) => cleanUrl(row.url)))
  const tabs = (await chrome.tabs.query({})) ?? []
  for (const tab of tabs) {
    const variants = urlVariants(tab.url)
    if (variants.length) {
      const isSaved = variants.some((url) => saved.has(url))
      setBadgeBackground(isSaved ? BADGE_SAVED : BADGE_DEFAULT, tab.id)
    }
  }
}

const updateBadge = async () => {
  await showCount()
  await repaintSavedBadges().catch(logError)
}

function logStorageChange(changes, areaName) {
  const changedItems = Object.keys(changes)
  changedItems.forEach((item) => {
    console.log('[Old]', changes[item].oldValue)
    console.log('[New]', changes[item].newValue)
  })
}

async function findSavedTab(url) {
  const variants = urlVariants(url)
  for (const variant of variants) {
    const row = await readLaterDB.getByIndex(variant)
    if (row) return row
  }
  if (variants.length === 0) return null
  return rows.find((row) => cleanUrl(row.url) === variants[0]) ?? null
}

async function markIfSaved(tabId, url) {
  if (await findSavedTab(url)) setBadgeBackground(BADGE_SAVED, tabId)
}

const syncStorageToDB = async () => {
  const storage = await chrome.storage.local.get()
  const { read_later: readLater, groups } = storage
  if (readLater) {
    let set = new Set()
    for (const item of readLater) {
      if (set.has(item.url)) {
        console.warn('Duplicate URL found in read later:', item.url)
        continue
      }
      set.add(item.url)
      try {
        await readLaterDB.add(item)
      } catch (error) {
        console.error('Error adding item to read later:', item, error)
        continue
      }
    }
  }
  if (groups) {
    for (const groupName of Object.keys(groups)) {
      try {
        await groupDB.add({ name: groupName, urls: groups[groupName] })
      } catch (error) {
        console.error('Error adding group:', groupName, error)
        continue
      }
    }
  }
}

const checkAndSyncStorage = async () => {
  const synced = (await chrome.storage.local.get({ synced: false })).synced
  if (!synced) {
    await syncStorageToDB()
    console.log('Storage synced to DB')
    await chrome.storage.local.set({ synced: true })
  }
  await initFuse()
}

let ready = null

// Retryable: a settled rejection would otherwise poison every later search for the
// lifetime of the worker, since nothing re-reads the store on its own any more.
function whenReady() {
  if (!ready) {
    ready = checkAndSyncStorage().catch((error) => {
      ready = null
      throw error
    })
  }
  return ready
}

async function closeTabs(ids) {
  const windowTabs = await chrome.tabs.query({ currentWindow: true })
  if (windowTabs.length && windowTabs.every((tab) => ids.includes(tab.id))) {
    await chrome.tabs.create({ windowId: windowTabs[0].windowId })
  }
  await chrome.tabs.remove(ids)
  return ids.length
}

async function getAndSaveTabsToReadLater({ close = false, everyTab = false } = {}) {
  const { tabs, skipped } = await getCurrentWindowTabsInfo(true, { everyTab })
  const inList = []
  let saved = 0
  let duplicates = 0

  for (const tab of tabs) {
    inList.push(tab.id)
    if (await findSavedTab(tab.url)) {
      setBadgeBackground(BADGE_DUPLICATE, tab.id)
      duplicates += 1
    } else {
      setBadgeBackground(BADGE_SAVED, tab.id)
      const { url, title, date } = tab
      const id = await readLaterDB.add({ url, title, date })
      indexAdd({ url, title, date, id })
      saved += 1
    }
  }

  for (const tab of skipped) setBadgeBackground(BADGE_SKIPPED, tab.id)

  setBadge(await readLaterDB.count())
  const closed = close && inList.length ? await closeTabs(inList) : 0
  return { saved, duplicates, skipped: skipped.length, closed }
}

async function saveUrl(rawUrl, title) {
  const url = urlVariants(rawUrl)[0]
  if (!url) return 'skipped'
  if (await findSavedTab(rawUrl)) return 'duplicate'
  const row = { url, title: title?.trim() || url, date: Date.now() }
  const id = await readLaterDB.add(row)
  indexAdd({ ...row, id })
  await updateBadge()
  return 'saved'
}

const menus = { SAVE_LINK: 'save-link', SAVE_PAGE: 'save-page' }

function createMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: menus.SAVE_LINK,
      title: 'Save link to Read Later',
      contexts: ['link'],
    })
    chrome.contextMenus.create({
      id: menus.SAVE_PAGE,
      title: 'Save page to Read Later',
      contexts: ['page'],
    })
  })
}

async function saveFromMenu(info, tab) {
  if (info.menuItemId === menus.SAVE_LINK) {
    return saveUrl(info.linkUrl, info.linkText)
  }
  if (info.menuItemId === menus.SAVE_PAGE && tab) {
    const outcome = await saveUrl(tab.url, tab.title)
    const color = { saved: BADGE_SAVED, duplicate: BADGE_DUPLICATE, skipped: BADGE_SKIPPED }[
      outcome
    ]
    setBadgeBackground(color, tab.id)
    return outcome
  }
}

/**
 * Merge an exported backup back in. Existing rows win: a tab whose URL is already saved
 * and a group whose name is taken are both skipped rather than overwritten.
 */
async function importData(data) {
  if (!data || typeof data !== 'object') {
    throw new Error('Expected an object with "read_later" and/or "groups"')
  }

  const { read_later: readLater, groups } = data
  const hasGroups = Array.isArray(groups) || (groups !== null && typeof groups === 'object')
  if (!Array.isArray(readLater) && !hasGroups) {
    throw new Error('This file has no "read_later" or "groups" — it is not a Read Later backup')
  }

  const result = { tabs: 0, groups: 0, duplicates: 0, rejected: 0 }

  if (Array.isArray(readLater)) {
    for (const item of readLater) {
      if (!item?.url || !item?.title) {
        result.rejected += 1
        continue
      }
      if (await findSavedTab(item.url)) {
        result.duplicates += 1
        continue
      }
      const tags = normalizeTags(item.tags)
      // Drop any exported id so the store assigns a fresh one.
      await readLaterDB.add({
        url: urlVariants(item.url)[0] ?? item.url,
        title: item.title,
        date: item.date ?? Date.now(),
        ...(tags.length > 0 && { tags }),
      })
      result.tabs += 1
    }
  }

  // Groups export as an array, but older backups hold a { name: urls } map.
  const groupList = Array.isArray(groups)
    ? groups
    : groups && typeof groups === 'object'
      ? Object.entries(groups).map(([name, urls]) => ({ name, urls }))
      : []

  for (const group of groupList) {
    if (!group?.name || !Array.isArray(group.urls)) {
      result.rejected += 1
      continue
    }
    try {
      await groupDB.add({ name: group.name, urls: group.urls })
      result.groups += 1
    } catch {
      // Duplicate name — the unique nameIndex rejects it.
      result.duplicates += 1
    }
  }

  await initFuse()
  await updateBadge()
  return result
}

/**
 * Replace a saved tab's tags. Reads first because IDB update() is a whole-record put.
 */
const MAX_TITLE_LENGTH = 500

async function updateTab(id, { tags, title }) {
  const existing = await readLaterDB.get(id)
  if (!existing) throw new Error(`No saved tab with id ${id}`)

  const next = { ...existing }
  if (tags !== undefined) {
    next.tags = normalizeTags(tags)
    if (next.tags.length === 0) delete next.tags
  }
  if (title !== undefined) {
    const trimmed = typeof title === 'string' ? title.trim() : ''
    if (!trimmed) throw new Error('A title cannot be empty')
    next.title = trimmed.slice(0, MAX_TITLE_LENGTH)
  }

  await readLaterDB.update(next)
  indexUpdate(next)
  return next
}

function selectedIds(ids) {
  const list = Array.isArray(ids) ? ids.filter((id) => Number.isFinite(id)) : []
  if (list.length === 0) throw new Error('Nothing selected')
  return [...new Set(list)]
}

async function removeTabs(ids) {
  const removed = []

  for (const id of selectedIds(ids)) {
    try {
      const tab = await readLaterDB.get(id)
      if (!tab) continue
      await readLaterDB.delete(id)
      indexRemove(id)
      removed.push(tab)
    } catch (error) {
      logError(error)
    }
  }

  await updateBadge()
  return { removed: removed.length, tabs: removed }
}

async function restoreTabs(tabs) {
  if (!Array.isArray(tabs) || tabs.length === 0) throw new Error('Nothing to restore')

  const restored = []
  let skipped = 0

  for (const tab of tabs) {
    const valid =
      Number.isFinite(tab?.id) && typeof tab.url === 'string' && typeof tab.title === 'string'
    if (!valid || (await findSavedTab(tab.url))) {
      skipped += 1
      continue
    }

    const row = { id: tab.id, url: tab.url, title: tab.title, date: tab.date }
    const tags = normalizeTags(tab.tags ?? [])
    if (tags.length) row.tags = tags

    try {
      await readLaterDB.add(row)
      restored.push(row)
    } catch (error) {
      logError(error)
      skipped += 1
    }
  }

  if (restored.length) indexRestore(restored)
  await updateBadge()
  return { restored: restored.length, skipped }
}

async function addTagsToTabs(ids, tags) {
  const list = selectedIds(ids)
  const incoming = normalizeTags(tags)
  if (incoming.length === 0) throw new Error('No tags to add')

  let updated = 0

  for (const id of list) {
    const existing = await readLaterDB.get(id)
    if (!existing) continue

    const next = { ...existing, tags: normalizeTags([...(existing.tags ?? []), ...incoming]) }
    await readLaterDB.update(next)
    indexUpdate(next)
    updated += 1
  }

  return { updated, tags: incoming }
}

async function removeTagsFromTabs(ids, tags) {
  const list = selectedIds(ids)
  const outgoing = new Set(normalizeTags(tags))
  if (outgoing.size === 0) throw new Error('No tags to remove')

  let updated = 0

  for (const id of list) {
    const existing = await readLaterDB.get(id)
    if (!existing?.tags?.some((tag) => outgoing.has(tag))) continue

    const next = { ...existing, tags: existing.tags.filter((tag) => !outgoing.has(tag)) }
    if (next.tags.length === 0) delete next.tags

    await readLaterDB.update(next)
    indexUpdate(next)
    updated += 1
  }

  return { updated, tags: [...outgoing] }
}

async function findGroup(name) {
  const group = typeof name === 'string' ? await groupDB.getByIndex(name) : null
  if (!group) throw new Error(`No group named "${name}"`)
  return group
}

async function removeUrlFromGroup(name, url) {
  const group = await findGroup(name)
  const urls = group.urls.filter((u) => u !== url)
  if (urls.length === group.urls.length) throw new Error('That URL is not in the group')

  await groupDB.update({ ...group, urls })
  return { name, total: urls.length }
}

async function renameGroup(name, newName) {
  const group = await findGroup(name)
  const target = typeof newName === 'string' ? newName.trim() : ''
  if (!target) throw new Error('Pick a group name')
  if (target === group.name) return { name: target }
  if (await groupDB.getByIndex(target)) throw new Error(`A group named "${target}" already exists`)

  await groupDB.update({ ...group, name: target })
  return { name: target }
}

async function deleteGroup(name) {
  const group = await findGroup(name)
  await groupDB.delete(group.id)
  return { name }
}

// Resolve ids against the store rather than the popup's list, which only holds
// the current search results.
async function urlsForIds(ids) {
  const found = await Promise.all(selectedIds(ids).map((id) => readLaterDB.get(id)))
  return found.filter(Boolean).map((tab) => tab.url)
}

async function addUrlsToGroup(name, urls) {
  const groupName = typeof name === 'string' ? name.trim() : ''
  if (!groupName) throw new Error('Pick a group name')

  const incoming = [...new Set((urls ?? []).filter((url) => typeof url === 'string' && url))]
  if (incoming.length === 0) throw new Error('No tabs to add')

  const existing = await groupDB.getByIndex(groupName)
  if (!existing) {
    await groupDB.add({ name: groupName, urls: incoming })
    return { name: groupName, added: incoming.length, total: incoming.length }
  }

  const merged = [...new Set([...existing.urls, ...incoming])]
  await groupDB.update({ ...existing, urls: merged })
  return { name: groupName, added: merged.length - existing.urls.length, total: merged.length }
}

async function saveGroups(groups) {
  if (!Array.isArray(groups)) throw new Error('Root must be an array')

  const names = new Set()
  const records = groups.map((group) => {
    if (!group?.name || typeof group.name !== 'string')
      throw new Error('Each group must have a "name" string')
    if (!Array.isArray(group.urls)) throw new Error('Each group must have a "urls" array')
    if (names.has(group.name)) throw new Error(`Duplicate group name "${group.name}"`)

    names.add(group.name)
    return { name: group.name, urls: group.urls }
  })

  await groupDB.replaceAll(records)
  return records
}

// onInstalled fires on every reload of an unpacked extension, so only seed into an
// empty store — re-adding the fixtures trips the unique name and url indexes.
async function seedDevData() {
  if (isProd) return

  try {
    if ((await groupDB.count()) === 0) {
      for (const group of devDB.groups) await groupDB.add(group)
    }
    if ((await readLaterDB.count()) === 0) {
      for (const tab of devDB.read_later) await readLaterDB.add(tab)
    }
  } catch (error) {
    logError(error)
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  saveFromMenu(info, tab).catch(logError)
})

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  createMenus()
  if (reason === 'install') {
    await openWindowsFirefoxShortcutWarning()
  }

  await seedDevData()
})

chrome.runtime.onStartup.addListener(() => {
  showCount()
})

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  switch (request.type) {
    case messages.REMOVE_TAB:
      readLaterDB
        .delete(request.tab.id)
        .then(() => {
          indexRemove(request.tab.id)
          updateBadge()
          sendResponse({ success: true })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.ADD_TAB:
      getAndSaveTabsToReadLater({
        close: request.close === true,
        everyTab: request.everyTab === true,
      })
        .then((result) => {
          sendResponse({ success: true, result })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.UPDATE_TAB:
      updateTab(request.tab.id, request.tab)
        .then((tab) => {
          sendResponse({ success: true, tab })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.GET_ALL_TABS:
      readLaterDB
        .getAll()
        .then((tabs) => {
          sendResponse({ success: true, tabs })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.GET_COUNT:
      readLaterDB
        .count()
        .then((count) => {
          sendResponse({ success: true, count })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.SEARCH_TABS:
      whenReady()
        .then(() => {
          const { positive, excluded } = splitQuery(request.query?.trim())
          const matched = positive ? fuse.search(positive).map((result) => result.item) : rows
          sendResponse({ success: true, tabs: excludeTerms(matched, excluded) })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.GET_TAGS:
      whenReady()
        .then(() => sendResponse({ success: true, tags: tagCounts(rows) }))
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.GET_GROUPS:
      groupDB
        .getAll()
        .then((groups) => {
          sendResponse({ success: true, groups })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.REMOVE_TABS:
      removeTabs(request.ids)
        .then((result) => {
          sendResponse({ success: true, result })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.GET_SAVED_TAB:
      findSavedTab(request.url)
        .then((tab) => {
          sendResponse({ success: true, tab })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.RESTORE_TABS:
      restoreTabs(request.tabs)
        .then((result) => {
          sendResponse({ success: true, result })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.ADD_TAGS:
      addTagsToTabs(request.ids, request.tags)
        .then((result) => {
          sendResponse({ success: true, result })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.REMOVE_TAGS:
      removeTagsFromTabs(request.ids, request.tags)
        .then((result) => {
          sendResponse({ success: true, result })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.REMOVE_FROM_GROUP:
      removeUrlFromGroup(request.name, request.url)
        .then((result) => {
          sendResponse({ success: true, result })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.RENAME_GROUP:
      renameGroup(request.name, request.newName)
        .then((result) => {
          sendResponse({ success: true, result })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.DELETE_GROUP:
      deleteGroup(request.name)
        .then((result) => {
          sendResponse({ success: true, result })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.ADD_TO_GROUP:
      ;(request.ids ? urlsForIds(request.ids) : Promise.resolve(request.urls))
        .then((urls) => addUrlsToGroup(request.name, urls))
        .then((result) => {
          sendResponse({ success: true, result })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.SAVE_GROUPS:
      saveGroups(request.groups)
        .then((groups) => {
          sendResponse({ success: true, groups })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.OPEN_GROUP_URLS:
      request.urls.toReversed().forEach((url, index) => {
        setTimeout(() => createTab(url), index * 250)
      })
      sendResponse({ success: true })
      break
    case messages.IMPORT_DATA:
      importData(request.data)
        .then((result) => {
          sendResponse({ success: true, result })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    case messages.EXPORT_DATA:
      Promise.all([readLaterDB.getAll(), groupDB.getAll()])
        .then(([readLater, groups]) => {
          sendResponse({ success: true, data: { read_later: readLater, groups } })
        })
        .catch((err) => {
          logError(err)
          sendResponse({ success: false, error: err.message })
        })
      break
    default:
      break
  }
  return true
})

chrome.action.setBadgeBackgroundColor({ color: BADGE_DEFAULT })
chrome.action.setBadgeTextColor({ color: 'white' })
chrome.storage.onChanged.addListener(logStorageChange)
chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.status === 'complete') markIfSaved(tabId, tab.url).catch(logError)
})
chrome.commands.onCommand.addListener(async (command) => {
  switch (command) {
    case commands.SAVE_TABS:
      await getAndSaveTabsToReadLater().catch(logError)
      break
    case commands.SAVE_AND_CLOSE_TABS:
      await getAndSaveTabsToReadLater({ close: true }).catch(logError)
      break
    default:
      break
  }
})

const main = async () => {
  try {
    await whenReady()
  } catch (error) {
    logError(error)
  }
  showCount()
}

main()
