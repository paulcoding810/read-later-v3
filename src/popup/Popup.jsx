import { useCallback, useEffect, useRef, useState } from 'react'
import { Toaster, toast } from 'sonner'
import packageData from '../../package.json'
import AddIcon from '../assets/circle_plus.svg?react'
import CheckIcon from '../assets/check.svg?react'
import CloseIcon from '../assets/close.svg?react'
import CopyIcon from '../assets/copy.svg?react'
import DeleteIcon from '../assets/delete.svg?react'
import DownloadIcon from '../assets/download.svg?react'
import UploadIcon from '../assets/upload.svg?react'
import EmptyIcon from '../assets/empty.svg?react'
import MoreIcon from '../assets/more.svg?react'
import OpenInNewIcon from '../assets/open_in_new.svg?react'
import LoadingIcon from '../assets/loading.svg?react'
import GroupsIcon from '../assets/workspaces.svg?react'
import DarkMode from '../assets/dark_mode.svg?react'
import LightMode from '../assets/light_mode.svg?react'
import ArrowIcon from '../assets/arrow_back.svg?react'
import { messages } from '../background/message'
import SearchBar from '../components/SearchBar'
import Tab from '../components/Tab'
import Groups from '../groups/Groups'
import '../tailwind.css'
import { iconCacheDB } from '../helper'
import { completeTag, normalizeTags, suggestTags } from '../utils/tags'
import { summariseSave } from '../utils/saveSummary'
import { absoluteDate, relativeDate } from '../utils/date'
import { isFirefox } from '../utils/browser'
import { save2Json } from '../utils/file'
import { createTab, getCurrentWindowTabs, resetIconCache } from '../utils/tabs'
import { useDarkMode } from '../hooks/useDarkMode'
import { useStoredFlag } from '../hooks/useStoredFlag'
import { byOldest } from '../utils/order'
import { moveActive, rowToOpen } from '../utils/listKeys'
import { linksAsMarkdown } from '../utils/links'

const SEARCH_DEBOUNCE_MS = 150

const send = (message) =>
  new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (response) =>
      resolve(
        response ?? { success: false, error: chrome.runtime.lastError?.message ?? 'No response' },
      ),
    )
  })

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`

const shorten = (text, max = 40) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

const exportJson = async () => {
  const response = await send({ type: messages.EXPORT_DATA })
  if (response.success) save2Json(response.data)
  else toast.error(`Could not download the backup: ${response.error}`)
}

const openUsagePage = () => {
  createTab(chrome.runtime.getURL('usage.html'), true)
}

export const isTabView = () => new URLSearchParams(location.search).get('view') === 'tab'

const openListInTab = () => {
  createTab(chrome.runtime.getURL('popup.html?view=tab'), true)
  window.close()
}

const openBackupPage = () => {
  createTab(chrome.runtime.getURL('backup.html'), true)
}

const openChangelog = () => {
  createTab('https://github.com/paulcoding810/read-later-v3/releases', true)
}

function MenuItem({ icon, label, hint, onClick }) {
  return (
    <button
      title={hint}
      onClick={onClick}
      className="flex items-center gap-2 rounded-sm px-3 py-2 text-sm text-gray-700 transition-colors hover:bg-blue-50 hover:text-blue-600 dark:text-gray-200 dark:hover:bg-gray-700 dark:hover:text-blue-400"
    >
      {icon}
      <span>{label}</span>
    </button>
  )
}

function MenuDivider() {
  return <div className="my-1 border-t border-gray-200 dark:border-gray-600" />
}

const menuIcon = 'size-4 shrink-0 text-blue-500 dark:text-blue-300 [&_path]:fill-current'

const copyTabUrl = async () => {
  try {
    const tabs = await getCurrentWindowTabs(true)
    const urls = tabs.map((tab) => tab.url)
    await navigator.clipboard.writeText(JSON.stringify(urls))
    toast.success(`Copied ${plural(urls.length, 'URL')}`)
  } catch (error) {
    toast.error(`Could not copy: ${error.message}`)
  }
}

const getReadLaterDatabase = async (query) => {
  return await new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ type: messages.SEARCH_TABS, query }, (response) => {
      if (response?.success) {
        resolve(response.tabs)
      } else {
        reject(new Error(response?.error ?? chrome.runtime.lastError?.message ?? 'No response'))
      }
    })
  })
}

const updateTabInDB = async (id, changes) => {
  return await new Promise((resolve) => {
    chrome.runtime.sendMessage(
      { type: messages.UPDATE_TAB, tab: { id, ...changes } },
      (response) => {
        resolve(response?.success ? response.tab : null)
      },
    )
  })
}

const getTags = async () => {
  return await new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: messages.GET_TAGS }, (response) => {
      resolve(response?.success ? response.tags : [])
    })
  })
}

const getGroups = async () => {
  return await new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: messages.GET_GROUPS }, (response) => {
      resolve(response?.success ? response.groups : [])
    })
  })
}

export function Popup() {
  const { darkMode, toggle: toggleDarkMode } = useDarkMode()
  const [showsGroups, setShowsGroups] = useState(false)
  const [tabs, setTabs] = useState([])
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const isChrome = !isFirefox()
  const [tagFilter, setTagFilter] = useState(null)
  const isFirstLoad = useRef(true)
  const [loadError, setLoadError] = useState(null)
  const [picker, setPicker] = useState(null)
  const [newGroup, setNewGroup] = useState('')
  const [pickerError, setPickerError] = useState(null)
  const [selected, setSelected] = useState(() => new Set())
  const [bulkTag, setBulkTag] = useState('')
  const [active, setActive] = useState(-1)
  const [knownTags, setKnownTags] = useState([])
  const [oldestFirst, toggleOldestFirst] = useStoredFlag('oldestFirst')
  const queryRef = useRef(query)
  const shownQueryRef = useRef(null)
  queryRef.current = query
  const [currentPage, setCurrentPage] = useState(null)

  const lookUpCurrentPage = useCallback(async () => {
    const [active] = await getCurrentWindowTabs(false).catch(() => [])
    const response = await send({ type: messages.GET_SAVED_TAB, url: active?.url })
    setCurrentPage(response.success ? response.tab : null)
  }, [])

  useEffect(() => {
    lookUpCurrentPage()
  }, [lookUpCurrentPage])

  const getDBAndSetTabs = useCallback(async (query, { quiet = false } = {}) => {
    if (!quiet) setIsLoading(true)
    try {
      const data = await getReadLaterDatabase(query)
      setTabs(query.trim() ? data : data.toReversed())
      shownQueryRef.current = query
      setLoadError(null)
    } catch (error) {
      console.error('failed to get data', error)
      if (quiet) return
      setTabs([])
      setLoadError(error.message)
    } finally {
      if (!quiet) setIsLoading(false)
    }
  }, [])

  const restoreTabs = async (removed) => {
    const response = await send({ type: messages.RESTORE_TABS, tabs: removed })
    if (!response.success) {
      toast.error(`Could not restore: ${response.error}`)
      return
    }
    const { restored, skipped } = response.result
    await getDBAndSetTabs(queryRef.current)
    lookUpCurrentPage()
    if (skipped) {
      toast(`Restored ${restored} of ${removed.length}`, {
        description: `${plural(skipped, 'tab')} had been saved again in the meantime`,
      })
    }
  }

  const deleteTabs = async (ids, describe) => {
    const response = await send({ type: messages.REMOVE_TABS, ids })

    if (!response.success) {
      toast.error(`Could not delete: ${response.error}`)
      getDBAndSetTabs(queryRef.current)
      return
    }

    lookUpCurrentPage()
    const removed = response.result.tabs
    if (removed.length < ids.length) getDBAndSetTabs(queryRef.current)
    if (removed.length === 0) return

    toast(describe(removed), {
      duration: 6000,
      action: { label: 'Undo', onClick: () => restoreTabs(removed) },
    })
  }

  const removeTab = (tab) => {
    setTabs((current) => current.filter((t) => t.id !== tab.id))
    deleteTabs([tab.id], () => `Removed "${shorten(tab.title)}"`)
  }

  const handleTagsChange = async (tab, tags) => {
    const previous = tab.tags ?? []
    setTabs((current) => current.map((t) => (t.id === tab.id ? { ...t, tags } : t)))

    const saved = await updateTabInDB(tab.id, { tags })
    if (!saved) {
      setTabs((current) => current.map((t) => (t.id === tab.id ? { ...t, tags: previous } : t)))
      toast.error('Could not save the tags')
    }
  }

  const handleTitleChange = async (tab, title) => {
    const previous = tab.title
    setTabs((current) => current.map((t) => (t.id === tab.id ? { ...t, title } : t)))

    const saved = await updateTabInDB(tab.id, { title })
    if (!saved) {
      setTabs((current) => current.map((t) => (t.id === tab.id ? { ...t, title: previous } : t)))
      toast.error('Could not rename it')
    }
  }

  const openGroupPicker = async () => {
    const tabs = await getCurrentWindowTabs(true)
    const urls = tabs.map((tab) => tab.url).filter((url) => url?.startsWith('http'))

    setNewGroup('')
    setPickerError(null)
    setPicker({ urls, count: urls.length, groups: await getGroups() })
  }

  const addToGroup = async (name) => {
    const { urls, ids } = picker
    const response = await send({ type: messages.ADD_TO_GROUP, name, urls, ids })
    if (response.success) {
      if (ids) setSelected(new Set())
      setPicker(null)
      setExpanded(false)
      const { added } = response.result
      const group = name.trim()
      toast.success(added ? `Added ${plural(added, 'tab')} to ${group}` : `Already in ${group}`)
    } else {
      setPickerError(response.error)
    }
  }

  const saveOpenTabs = async (close, everyTab = false) => {
    const response = await send({ type: messages.ADD_TAB, close, everyTab })
    setExpanded(false)
    if (!response.success) {
      toast.error(`Could not save: ${response.error}`)
      return
    }
    const summary = summariseSave(response.result)
    if (response.result.saved) getDBAndSetTabs(queryRef.current)
    lookUpCurrentPage()
    const show = { success: toast.success, error: toast.error, info: toast }[summary.kind]
    show(summary.message, { description: summary.description })
  }

  const toggleSelected = (id) => {
    setSelected((current) => {
      const next = new Set(current)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  const removeSelected = () => {
    const ids = [...selected]
    setTabs((current) => current.filter((tab) => !selected.has(tab.id)))
    setSelected(new Set())

    deleteTabs(ids, (removed) => `Deleted ${plural(removed.length, 'tab')}`)
  }

  const tagSelected = async () => {
    const ids = [...selected]
    const response = await send({ type: messages.ADD_TAGS, ids, tags: bulkTag })
    if (!response.success) {
      toast.error(`Could not tag: ${response.error}`)
      return
    }

    const added = response.result.tags
    setTabs((current) =>
      current.map((tab) =>
        selected.has(tab.id)
          ? { ...tab, tags: normalizeTags([...(tab.tags ?? []), ...added]) }
          : tab,
      ),
    )
    setBulkTag('')
    setSelected(new Set())
    toast.success(`Tagged ${plural(response.result.updated, 'tab')} with ${added.join(', ')}`)
  }

  const untagSelected = async (input) => {
    const ids = [...selected]
    const response = await send({ type: messages.REMOVE_TAGS, ids, tags: input })
    if (!response.success) {
      toast.error(`Could not untag: ${response.error}`)
      return
    }

    const removed = new Set(response.result.tags)
    setTabs((current) =>
      current.map((tab) => {
        if (!selected.has(tab.id) || !tab.tags) return tab
        const tags = tab.tags.filter((tag) => !removed.has(tag))
        return { ...tab, tags: tags.length ? tags : undefined }
      }),
    )
    setBulkTag('')
    const { updated, tags } = response.result
    if (updated) toast.success(`Removed ${tags.join(', ')} from ${plural(updated, 'tab')}`)
    else toast(`None of the selected tabs had ${tags.join(', ')}`)
  }

  const submitBulkTag = () => {
    const value = bulkTag.trim()
    if (!value) return
    // "-tag" or "!tag" reads as removal; left alone it would add a literal "-tag" chip.
    if (/^[-!]/.test(value)) untagSelected(value.replace(/(^|\s)[-!]+/g, '$1'))
    else tagSelected()
  }

  const copySelected = async () => {
    const chosen = visibleTabs.filter((tab) => selected.has(tab.id))
    try {
      await navigator.clipboard.writeText(linksAsMarkdown(chosen))
      toast.success(`Copied ${chosen.length} ${chosen.length === 1 ? 'link' : 'links'} as Markdown`)
    } catch {
      toast.error('Could not copy the links')
    }
  }

  const groupSelected = async () => {
    setNewGroup('')
    setPickerError(null)
    setExpanded(true)
    setPicker({ ids: [...selected], count: selected.size, groups: await getGroups() })
  }

  const handleTagClick = (tag) => {
    setTagFilter((current) => (current === tag ? null : tag))
  }

  useEffect(() => {
    getTags().then(setKnownTags)
  }, [tabs])

  useEffect(() => {
    if (!isTabView()) return
    const refresh = () => {
      if (document.visibilityState === 'visible') getDBAndSetTabs(queryRef.current, { quiet: true })
    }
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [getDBAndSetTabs])

  useEffect(() => {
    // The first load is the popup opening, so show the list straight away; only
    // typing is debounced.
    if (isFirstLoad.current) {
      isFirstLoad.current = false
      getDBAndSetTabs(query)
      return
    }

    const timer = setTimeout(() => getDBAndSetTabs(query), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [query])

  const shownPage = currentPage && (tabs.find((tab) => tab.id === currentPage.id) ?? currentPage)

  const arrange = (list) => {
    const filtered = tagFilter ? list.filter((tab) => (tab.tags ?? []).includes(tagFilter)) : list
    return oldestFirst && !query.trim() ? byOldest(filtered) : filtered
  }
  const visibleTabs = arrange(tabs)

  useEffect(() => setActive(-1), [query, tagFilter])

  const activeIndex = Math.min(active, visibleTabs.length - 1)

  const handleSearchKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setActive(moveActive(activeIndex, event.key, visibleTabs.length))
      return
    }
    if (event.key !== 'Enter') return
    event.preventDefault()
    const { shiftKey, altKey, metaKey, ctrlKey } = event
    const open = (tab) => {
      if (!tab) return
      createTab(tab.url, false, shiftKey)
      if (altKey || metaKey || ctrlKey) removeTab(tab)
    }
    if (shownQueryRef.current === query) {
      open(visibleTabs[rowToOpen(activeIndex, visibleTabs.length, query.trim() !== '')])
      return
    }
    if (!query.trim()) return
    getReadLaterDatabase(query)
      .then((results) => open(arrange(results)[0]))
      .catch((error) => console.error('failed to search', error))
  }

  const toaster = (
    <Toaster
      theme={darkMode ? 'dark' : 'light'}
      position="bottom-center"
      mobileOffset={8}
      visibleToasts={1}
    />
  )

  if (showsGroups)
    return (
      <>
        <Groups {...{ setShowsGroups, darkMode }} />
        {toaster}
      </>
    )

  return (
    <div
      className={`relative flex w-full flex-col gap-2 bg-white p-2 dark:bg-gray-900 ${
        expanded ? 'min-h-80' : ''
      }`}
    >
      <div className="sticky top-0 z-10 flex flex-col gap-1.5 bg-white pb-2 dark:bg-gray-900">
        <div className="flex flex-row items-center gap-1.5">
          <SearchBar {...{ query, setQuery }} onKeyDown={handleSearchKeyDown} />
          <button
            title="More"
            onClick={() => setExpanded(!expanded)}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
              expanded
                ? 'border-blue-300 bg-blue-100 dark:border-blue-700 dark:bg-blue-900/50'
                : 'border-gray-300 hover:border-gray-400 hover:bg-gray-100 dark:border-gray-600 dark:hover:border-gray-500 dark:hover:bg-gray-800'
            }`}
          >
            <MoreIcon
              aria-hidden="true"
              className={`size-5 text-blue-500 transition-transform dark:text-blue-300 [&_path]:fill-current ${
                expanded ? 'rotate-90' : ''
              }`}
            />
          </button>
          <button
            title="Groups"
            onClick={() => setShowsGroups(!showsGroups)}
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors ${
              showsGroups
                ? 'border-blue-300 bg-blue-100 dark:border-blue-700 dark:bg-blue-900/50'
                : 'border-gray-300 hover:border-gray-400 hover:bg-gray-100 dark:border-gray-600 dark:hover:border-gray-500 dark:hover:bg-gray-800'
            }`}
          >
            <GroupsIcon
              aria-hidden="true"
              className="size-5 text-blue-500 dark:text-blue-300 [&_path]:fill-current"
            />
          </button>
        </div>
        {shownPage && (
          <div className="flex items-center gap-1.5 rounded-sm border border-green-200 bg-green-50 px-2 py-1 text-xs text-green-800 dark:border-green-900 dark:bg-green-950/40 dark:text-green-200">
            <CheckIcon aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="min-w-0 flex-1 truncate" title={absoluteDate(shownPage.date)}>
              This page is saved
              {relativeDate(shownPage.date) && ` · ${relativeDate(shownPage.date)}`}
              {shownPage.tags?.length ? ` · ${shownPage.tags.join(', ')}` : ''}
            </span>
            <button
              className="shrink-0 rounded-sm px-1.5 py-0.5 font-medium hover:bg-green-100 dark:hover:bg-green-900/50"
              onClick={() => removeTab(shownPage)}
            >
              Remove
            </button>
          </div>
        )}
        {selected.size > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-gray-500 dark:text-gray-400">{selected.size} selected</span>

            <input
              value={bulkTag}
              placeholder="tag these…"
              title="Enter adds the tags. Start with - to remove them instead."
              className="w-24 rounded-full border border-gray-300 px-2 py-0.5 text-xs outline-hidden dark:border-gray-600 dark:bg-gray-800"
              onChange={(e) => setBulkTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitBulkTag()
                if (e.key === 'Escape') setBulkTag('')
              }}
            />
            {bulkTag &&
              suggestTags(knownTags, bulkTag, [], 4).map((tag) => (
                <button
                  key={tag}
                  className="rounded-full border border-dashed border-gray-300 px-2 py-0.5 text-gray-500 hover:border-blue-400 hover:text-blue-600 dark:border-gray-600 dark:text-gray-400"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setBulkTag(completeTag(bulkTag, tag))}
                >
                  {tag}
                </button>
              ))}
            {bulkTag.trim() && (
              <button
                className="rounded-full bg-gray-100 px-2 py-0.5 hover:bg-red-100 dark:bg-gray-700 dark:hover:bg-red-900/40"
                onClick={() => untagSelected(bulkTag.replace(/(^|\s)[-!]+/g, '$1'))}
              >
                Untag
              </button>
            )}

            <button
              className="rounded-full bg-gray-100 px-2 py-0.5 hover:bg-blue-100 dark:bg-gray-700 dark:hover:bg-blue-900/50"
              title="Copies a Markdown list of links that pastes as text anywhere"
              onClick={copySelected}
            >
              Copy links
            </button>
            <button
              className="rounded-full bg-gray-100 px-2 py-0.5 hover:bg-blue-100 dark:bg-gray-700 dark:hover:bg-blue-900/50"
              onClick={groupSelected}
            >
              Add to group
            </button>
            <button
              className="rounded-full bg-gray-100 px-2 py-0.5 text-red-600 hover:bg-red-100 dark:bg-gray-700 dark:text-red-300 dark:hover:bg-red-900/40"
              onClick={removeSelected}
            >
              Delete
            </button>

            {visibleTabs.length > selected.size && (
              <button
                className="text-blue-500 hover:underline dark:text-blue-300"
                onClick={() => setSelected(new Set(visibleTabs.map((tab) => tab.id)))}
              >
                Select all {visibleTabs.length}
              </button>
            )}
            <button
              className="text-gray-500 hover:underline dark:text-gray-400"
              onClick={() => setSelected(new Set())}
            >
              Clear
            </button>
          </div>
        )}
        {tagFilter && (
          <div className="flex items-center">
            <span className="flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-xs text-blue-700 dark:bg-blue-900/50 dark:text-blue-200">
              tag: {tagFilter}
              <button aria-label="Clear tag filter" onClick={() => setTagFilter(null)}>
                <CloseIcon className="size-3" />
              </button>
            </span>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-8">
          <LoadingIcon
            aria-label="Loading"
            className="size-8 animate-spin text-blue-500 dark:text-blue-300 [&_circle]:stroke-current"
          />
        </div>
      ) : (
        <div className={expanded ? 'pointer-events-none opacity-50' : ''}>
          {visibleTabs.length === 0 && (
            <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
              <EmptyIcon aria-hidden="true" className="size-16 opacity-50" />
              <div className="text-sm text-gray-600 dark:text-gray-400">
                {loadError ? (
                  <div className="flex flex-col gap-1">
                    <span>Could not read your saved tabs</span>
                    <span className="text-xs text-gray-400">{loadError}</span>
                    <button
                      className="text-xs text-blue-500 hover:underline dark:text-blue-300"
                      onClick={() => getDBAndSetTabs(query)}
                    >
                      Try again
                    </button>
                  </div>
                ) : tagFilter ? (
                  <div className="flex flex-col gap-1">
                    <span>
                      No tabs tagged "{tagFilter}"{query ? ` matching "${query}"` : ''}
                    </span>
                    <button
                      className="text-xs text-blue-500 hover:underline dark:text-blue-300"
                      onClick={() => setTagFilter(null)}
                    >
                      Clear filter
                    </button>
                  </div>
                ) : query ? (
                  <span>No results found for "{query}"</span>
                ) : (
                  <div className="flex flex-col gap-1">
                    <span>No saved tabs yet</span>
                    <span className="text-xs text-gray-400">
                      Press{' '}
                      <kbd className="rounded-sm border bg-gray-100 px-1.5 py-0.5 text-xs dark:border-gray-600 dark:bg-gray-700">
                        Ctrl
                      </kbd>{' '}
                      +{' '}
                      <kbd className="rounded-sm border bg-gray-100 px-1.5 py-0.5 text-xs dark:border-gray-600 dark:bg-gray-700">
                        B
                      </kbd>{' '}
                      to add the current tab
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
          {visibleTabs.map((tab, index) => (
            <Tab
              key={tab.id}
              {...tab}
              active={index === activeIndex}
              onRemove={() => removeTab(tab)}
              onTagsChange={(tags) => handleTagsChange(tab, tags)}
              onTitleChange={(title) => handleTitleChange(tab, title)}
              knownTags={knownTags}
              onTagClick={handleTagClick}
              selected={selected.has(tab.id)}
              onToggleSelect={() => toggleSelected(tab.id)}
            />
          ))}
        </div>
      )}

      {expanded && (
        <>
          <button
            aria-label="Close menu"
            className="fixed inset-0 z-40 cursor-default"
            onClick={() => {
              setExpanded(false)
              setPicker(null)
            }}
          />
          <div className="absolute top-14 right-2 z-50 flex flex-col items-stretch gap-1 rounded-lg border border-gray-200 bg-white p-2 shadow-xl dark:border-gray-600 dark:bg-gray-800">
            {picker ? (
              <>
                <div className="px-3 py-1 text-xs text-gray-500 dark:text-gray-400">
                  Add {picker.count} {picker.count === 1 ? 'tab' : 'tabs'} to
                </div>

                {picker.groups.map((group) => (
                  <MenuItem
                    key={group.name}
                    icon={<GroupsIcon aria-hidden="true" className={menuIcon} />}
                    label={group.name}
                    hint={`${group.urls.length} already in this group`}
                    onClick={() => addToGroup(group.name)}
                  />
                ))}

                <input
                  autoFocus
                  value={newGroup}
                  placeholder="New group…"
                  className="mx-1 rounded-sm border border-gray-300 px-2 py-1 text-sm outline-hidden dark:border-gray-600 dark:bg-gray-900"
                  onChange={(e) => setNewGroup(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newGroup.trim()) addToGroup(newGroup)
                    if (e.key === 'Escape') setPicker(null)
                  }}
                />

                {pickerError && <div className="px-3 py-1 text-xs text-red-500">{pickerError}</div>}

                <MenuDivider />

                <MenuItem
                  icon={<CloseIcon aria-hidden="true" className={menuIcon} />}
                  label="Cancel"
                  onClick={() => setPicker(null)}
                />
              </>
            ) : (
              <>
                <MenuItem
                  icon={
                    <AddIcon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-blue-500 dark:text-blue-300 [&_*]:stroke-current"
                    />
                  }
                  label="Save Selected Tabs"
                  hint="Every tab selected in this window — just the current one if you have not multi-selected"
                  onClick={() => saveOpenTabs(false)}
                />

                <MenuItem
                  icon={<CloseIcon aria-hidden="true" className={menuIcon} />}
                  label="Save & Close Selected Tabs"
                  hint="Saves those tabs, then closes the ones now in your list. Tabs that can't be saved stay open."
                  onClick={() => saveOpenTabs(true)}
                />

                <MenuItem
                  icon={<AddIcon aria-hidden="true" className={menuIcon} />}
                  label="Save All Tabs in Window"
                  hint="Saves every tab in this window, highlighted or not. Pinned tabs are left out."
                  onClick={() => saveOpenTabs(false, true)}
                />

                <MenuItem
                  icon={<CopyIcon aria-hidden="true" className={menuIcon} />}
                  label="Copy Selected Tab URLs"
                  hint="Copies those same tabs' URLs to the clipboard as JSON — not your saved list"
                  onClick={() => {
                    copyTabUrl()
                    setExpanded(false)
                  }}
                />

                <MenuItem
                  icon={<GroupsIcon aria-hidden="true" className={menuIcon} />}
                  label="Add Selected to Group…"
                  hint="Puts those same open tabs' URLs into a group, keeping what is already there"
                  onClick={openGroupPicker}
                />

                <MenuDivider />

                <MenuItem
                  icon={<DownloadIcon aria-hidden="true" className={menuIcon} />}
                  label="Download Backup"
                  hint="Your whole reading list and every group, as a JSON file"
                  onClick={() => {
                    exportJson()
                    setExpanded(false)
                  }}
                />

                <MenuItem
                  icon={<UploadIcon aria-hidden="true" className={menuIcon} />}
                  label="Restore or Import…"
                  hint="Merge in a Read Later backup, a Pocket export or a bookmarks file"
                  onClick={() => {
                    openBackupPage()
                    setExpanded(false)
                  }}
                />

                <MenuItem
                  icon={
                    <DeleteIcon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-red-500 dark:text-red-300 [&_path]:fill-current"
                    />
                  }
                  label="Clear Icon Cache"
                  hint="Drops saved favicons — they come back as rows load again"
                  onClick={async () => {
                    await iconCacheDB.clear()
                    resetIconCache()
                    setExpanded(false)
                    toast('Icon cache cleared')
                  }}
                />

                <MenuDivider />

                {!isTabView() && (
                  <MenuItem
                    icon={<OpenInNewIcon aria-hidden="true" className={menuIcon} />}
                    label="Open List in a Tab"
                    hint="A wider list that stays open while you work through it"
                    onClick={openListInTab}
                  />
                )}

                <MenuItem
                  icon={<OpenInNewIcon aria-hidden="true" className={menuIcon} />}
                  label="Shortcuts"
                  hint="Opens the full list of keys and click actions in a new tab"
                  onClick={() => {
                    openUsagePage()
                    setExpanded(false)
                  }}
                />

                <MenuItem
                  icon={
                    darkMode ? (
                      <DarkMode aria-hidden="true" className={menuIcon} />
                    ) : (
                      <LightMode aria-hidden="true" className={menuIcon} />
                    )
                  }
                  label={darkMode ? 'Light Mode' : 'Dark Mode'}
                  onClick={toggleDarkMode}
                />

                <MenuItem
                  icon={
                    <ArrowIcon
                      aria-hidden="true"
                      className={`${menuIcon} ${oldestFirst ? 'rotate-90' : '-rotate-90'}`}
                    />
                  }
                  label={oldestFirst ? 'Newest First' : 'Oldest First'}
                  hint="Switches which end of your list comes first when you are not searching"
                  onClick={toggleOldestFirst}
                />
              </>
            )}

            {/* custom firefox version */}
            <button
              title="See what changed on GitHub"
              onClick={() => {
                openChangelog()
                setExpanded(false)
              }}
              className="mt-1 border-t pt-2 text-center text-xs text-gray-400 transition-colors hover:text-blue-500 dark:border-gray-600 dark:text-gray-500 dark:hover:text-blue-300"
            >
              v{isChrome ? packageData.version : '3' + packageData.version.slice(1)}
            </button>
          </div>
        </>
      )}
      {toaster}
    </div>
  )
}

export default Popup
