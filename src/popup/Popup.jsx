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
import MoreIcon from '../assets/more.svg?react'
import OpenInNewIcon from '../assets/open_in_new.svg?react'
import GroupsIcon from '../assets/workspaces.svg?react'
import DarkMode from '../assets/dark_mode.svg?react'
import LightMode from '../assets/light_mode.svg?react'
import ArrowIcon from '../assets/arrow_back.svg?react'
import { messages } from '../background/message'
import SearchBar from '../components/SearchBar'
import Tab from '../components/Tab'
import { Button, IconButton, iconClass } from '../components/ui/Button'
import { SuggestionChip } from '../components/ui/Chip'
import { EmptyState } from '../components/ui/EmptyState'
import { Combo } from '../components/ui/Kbd'
import { PageShell } from '../components/ui/PageShell'
import { Menu, MenuItem, MenuSection } from '../components/ui/Menu'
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
  const [scrolled, setScrolled] = useState(false)
  const headerRef = useRef(null)
  const barRef = useRef(null)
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
    const scroller = isTabView() ? window : document.getElementById('app')
    if (!scroller) return
    const onScroll = () =>
      setScrolled((scroller === window ? window.scrollY : scroller.scrollTop) > 0)
    scroller.addEventListener('scroll', onScroll, { passive: true })
    return () => scroller.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const root = document.documentElement
    const measure = () => {
      root.style.setProperty('--sticky-top', `${headerRef.current?.offsetHeight ?? 0}px`)
      root.style.setProperty('--sticky-bottom', `${barRef.current?.offsetHeight ?? 0}px`)
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (headerRef.current) observer.observe(headerRef.current)
    if (barRef.current) observer.observe(barRef.current)
    return () => observer.disconnect()
  }, [selected.size > 0, showsGroups])

  const closeMenu = useCallback(() => {
    setExpanded(false)
    setPicker(null)
  }, [])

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
      mobileOffset={selected.size > 0 ? { bottom: 124 } : 8}
      offset={selected.size > 0 ? { bottom: 140 } : 24}
      visibleToasts={1}
      toastOptions={{
        style: {
          background: 'var(--surface-raised)',
          color: 'var(--fg)',
          border: '1px solid var(--line)',
          fontSize: '13px',
        },
      }}
    />
  )

  if (showsGroups)
    return (
      <>
        <Groups {...{ setShowsGroups, darkMode }} />
        {toaster}
      </>
    )

  const tabView = isTabView()

  const list = (
    <div
      className={`bg-surface text-fg relative flex w-full flex-col ${expanded ? 'min-h-[576px]' : ''} ${
        tabView ? 'rounded-panel' : ''
      }`}
    >
      <div
        ref={headerRef}
        className={`bg-surface sticky ${tabView ? 'top-14' : 'top-0'} z-10 flex flex-col gap-2 p-2 transition-shadow ${tabView ? 'rounded-t-panel' : ''} ${
          scrolled ? 'shadow-[0_1px_0_var(--line)]' : ''
        }`}
      >
        <div className="flex flex-row items-center gap-1">
          <SearchBar {...{ query, setQuery }} onKeyDown={handleSearchKeyDown} />
          <IconButton
            title="Groups"
            active={showsGroups}
            onClick={() => setShowsGroups(!showsGroups)}
          >
            <GroupsIcon aria-hidden="true" className="size-[18px] [&_path]:fill-current" />
          </IconButton>
          <IconButton title="More" active={expanded} onClick={() => setExpanded(!expanded)}>
            <MoreIcon aria-hidden="true" className="size-[18px] [&_path]:fill-current" />
          </IconButton>
        </div>
        {shownPage && (
          <div className="rounded-control bg-success-soft text-success flex h-7 items-center gap-1.5 pr-1 pl-2 text-xs">
            <CheckIcon aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="min-w-0 flex-1 truncate" title={absoluteDate(shownPage.date)}>
              This page is saved
              {relativeDate(shownPage.date) && ` · ${relativeDate(shownPage.date)}`}
              {shownPage.tags?.length ? ` · ${shownPage.tags.join(', ')}` : ''}
            </span>
            <button
              className="hover:bg-success/15 h-5 shrink-0 rounded-[4px] px-1.5 font-medium"
              onClick={() => removeTab(shownPage)}
            >
              Remove
            </button>
          </div>
        )}
        {tagFilter && (
          <div className="text-fg-subtle flex items-center gap-1.5 text-xs">
            Tagged
            <span className="bg-accent-soft text-accent inline-flex items-center gap-1 rounded-full py-0.5 pr-1 pl-2 font-medium">
              {tagFilter}
              <button
                aria-label="Clear tag filter"
                className="hover:bg-accent/15 rounded-full p-0.5"
                onClick={() => setTagFilter(null)}
              >
                <CloseIcon className="size-3" />
              </button>
            </span>
          </div>
        )}
      </div>

      {isLoading ? (
        <div aria-label="Loading" aria-busy="true">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="border-line flex items-start gap-2.5 border-b px-2.5 py-2">
              <span className="bg-surface-sunken mt-px size-4 shrink-0 animate-pulse rounded-[3px]" />
              <div className="flex flex-1 flex-col gap-1.5">
                <span
                  className="bg-surface-sunken h-3 animate-pulse rounded-full"
                  style={{ width: `${80 - ((i * 17) % 35)}%` }}
                />
                <span className="bg-surface-sunken h-2.5 w-24 animate-pulse rounded-full" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={expanded ? 'pointer-events-none opacity-50' : ''}>
          {visibleTabs.length === 0 &&
            (loadError ? (
              <EmptyState title="Could not read your saved tabs">
                <span>{loadError}</span>
                <Button size="sm" variant="ghost" onClick={() => getDBAndSetTabs(query)}>
                  Try again
                </Button>
              </EmptyState>
            ) : tagFilter ? (
              <EmptyState
                title={`No tabs tagged "${tagFilter}"${query ? ` matching "${query}"` : ''}`}
              >
                <Button size="sm" variant="ghost" onClick={() => setTagFilter(null)}>
                  Clear filter
                </Button>
              </EmptyState>
            ) : query ? (
              <EmptyState title={`No results found for "${query}"`} />
            ) : (
              <EmptyState title="No saved tabs yet">
                <span className="flex items-center gap-1">
                  Press <Combo keys={['Ctrl', 'B']} /> to add the current tab
                </span>
              </EmptyState>
            ))}
          {visibleTabs.map((tab, index) => (
            <Tab
              key={tab.id}
              {...tab}
              active={index === activeIndex}
              wide={tabView}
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

      {selected.size > 0 && (
        <div
          ref={barRef}
          className={`border-line bg-surface-raised sticky bottom-0 z-10 flex flex-col gap-2 border-t p-2 shadow-[0_-8px_16px_-12px_rgb(0_0_0/0.3)] ${
            tabView ? 'rounded-b-panel' : ''
          }`}
        >
          <div className="flex items-center gap-2 text-xs">
            <span className="text-fg font-medium">{selected.size} selected</span>
            {visibleTabs.length > selected.size && (
              <button
                className="text-accent hover:underline"
                onClick={() => setSelected(new Set(visibleTabs.map((tab) => tab.id)))}
              >
                Select all {visibleTabs.length}
              </button>
            )}
            <button
              className="text-fg-subtle hover:text-fg ml-auto"
              onClick={() => setSelected(new Set())}
            >
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <input
              value={bulkTag}
              placeholder="Tag these… (start with - to untag)"
              title="Enter adds the tags. Start with - to remove them instead."
              className="rounded-control border-line-strong bg-surface text-fg placeholder:text-fg-subtle focus:border-accent h-7 min-w-0 flex-1 border px-2 text-xs outline-none"
              onChange={(e) => setBulkTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitBulkTag()
                if (e.key === 'Escape') {
                  e.stopPropagation()
                  setBulkTag('')
                }
              }}
            />
            {bulkTag.trim() && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => untagSelected(bulkTag.replace(/(^|\s)[-!]+/g, '$1'))}
              >
                Untag
              </Button>
            )}
            {bulkTag && suggestTags(knownTags, bulkTag, [], 4).length > 0 && (
              <div className="flex w-full flex-wrap gap-1">
                {suggestTags(knownTags, bulkTag, [], 4).map((tag) => (
                  <SuggestionChip key={tag} onPick={() => setBulkTag(completeTag(bulkTag, tag))}>
                    {tag}
                  </SuggestionChip>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1">
            <Button
              size="sm"
              title="Copies a Markdown list of links that pastes as text anywhere"
              onClick={copySelected}
            >
              Copy links
            </Button>
            <Button size="sm" onClick={groupSelected}>
              Add to group
            </Button>
            <Button size="sm" variant="danger" className="ml-auto" onClick={removeSelected}>
              Delete
            </Button>
          </div>
        </div>
      )}

      {expanded && (
        <Menu onClose={closeMenu} className="top-12 right-2">
          {picker ? (
            <MenuSection label={`Add ${plural(picker.count, 'tab')} to`}>
              {picker.groups.map((group) => (
                <MenuItem
                  key={group.name}
                  icon={<GroupsIcon aria-hidden="true" className={iconClass} />}
                  label={group.name}
                  hint={`${group.urls.length} already in this group`}
                  onClick={() => addToGroup(group.name)}
                />
              ))}
              <input
                autoFocus
                value={newGroup}
                placeholder="New group…"
                className="rounded-control border-line-strong bg-surface focus:border-accent mx-1 my-1 h-8 border px-2 text-[13px] outline-none"
                onChange={(e) => setNewGroup(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newGroup.trim()) addToGroup(newGroup)
                  if (e.key === 'Escape') {
                    e.stopPropagation()
                    setPicker(null)
                  }
                }}
              />
              {pickerError && <div className="text-danger px-2 py-1 text-xs">{pickerError}</div>}
              <MenuItem
                icon={<CloseIcon aria-hidden="true" className={iconClass} />}
                label="Cancel"
                onClick={() => setPicker(null)}
              />
            </MenuSection>
          ) : (
            <>
              <MenuSection label="Save">
                <MenuItem
                  icon={
                    <AddIcon aria-hidden="true" className="size-4 shrink-0 [&_*]:stroke-current" />
                  }
                  label="Save Selected Tabs"
                  hint="Every tab selected in this window — just the current one if you have not multi-selected"
                  onClick={() => saveOpenTabs(false)}
                />
                <MenuItem
                  icon={<CloseIcon aria-hidden="true" className={iconClass} />}
                  label="Save & Close Selected Tabs"
                  hint="Saves those tabs, then closes the ones now in your list. Tabs that can't be saved stay open."
                  onClick={() => saveOpenTabs(true)}
                />
                <MenuItem
                  icon={
                    <AddIcon aria-hidden="true" className="size-4 shrink-0 [&_*]:stroke-current" />
                  }
                  label="Save All Tabs in Window"
                  hint="Saves every tab in this window, highlighted or not. Pinned tabs are left out."
                  onClick={() => saveOpenTabs(false, true)}
                />
              </MenuSection>

              <MenuSection label="Selected tabs">
                <MenuItem
                  icon={<CopyIcon aria-hidden="true" className={iconClass} />}
                  label="Copy Selected Tab URLs"
                  hint="Copies those same tabs' URLs to the clipboard as JSON — not your saved list"
                  onClick={() => {
                    copyTabUrl()
                    setExpanded(false)
                  }}
                />
                <MenuItem
                  icon={<GroupsIcon aria-hidden="true" className={iconClass} />}
                  label="Add Selected to Group…"
                  hint="Puts those same open tabs' URLs into a group, keeping what is already there"
                  onClick={openGroupPicker}
                />
              </MenuSection>

              <MenuSection label="List">
                <MenuItem
                  icon={
                    <ArrowIcon
                      aria-hidden="true"
                      className={`${iconClass} ${oldestFirst ? 'rotate-90' : '-rotate-90'}`}
                    />
                  }
                  label={oldestFirst ? 'Newest First' : 'Oldest First'}
                  hint="Switches which end of your list comes first when you are not searching"
                  onClick={toggleOldestFirst}
                />
                {!isTabView() && (
                  <MenuItem
                    icon={<OpenInNewIcon aria-hidden="true" className={iconClass} />}
                    label="Open List in a Tab"
                    hint="A wider list that stays open while you work through it"
                    onClick={openListInTab}
                  />
                )}
              </MenuSection>

              <MenuSection label="Data">
                <MenuItem
                  icon={<DownloadIcon aria-hidden="true" className={iconClass} />}
                  label="Download Backup"
                  hint="Your whole reading list and every group, as a JSON file"
                  onClick={() => {
                    exportJson()
                    setExpanded(false)
                  }}
                />
                <MenuItem
                  icon={<UploadIcon aria-hidden="true" className={iconClass} />}
                  label="Restore or Import…"
                  hint="Merge in a Read Later backup, a Pocket export or a bookmarks file"
                  onClick={() => {
                    openBackupPage()
                    setExpanded(false)
                  }}
                />
                <MenuItem
                  tone="danger"
                  icon={<DeleteIcon aria-hidden="true" className={iconClass} />}
                  label="Clear Icon Cache"
                  hint="Drops saved favicons — they come back as rows load again"
                  onClick={async () => {
                    await iconCacheDB.clear()
                    resetIconCache()
                    setExpanded(false)
                    toast('Icon cache cleared')
                  }}
                />
              </MenuSection>

              <MenuSection>
                <MenuItem
                  icon={
                    darkMode ? (
                      <LightMode aria-hidden="true" className={iconClass} />
                    ) : (
                      <DarkMode aria-hidden="true" className={iconClass} />
                    )
                  }
                  label={darkMode ? 'Light Mode' : 'Dark Mode'}
                  onClick={toggleDarkMode}
                />
                <MenuItem
                  icon={<OpenInNewIcon aria-hidden="true" className={iconClass} />}
                  label="Shortcuts"
                  hint="Opens the full list of keys and click actions in a new tab"
                  onClick={() => {
                    openUsagePage()
                    setExpanded(false)
                  }}
                />
              </MenuSection>
            </>
          )}

          <button
            title="See what changed on GitHub"
            onClick={() => {
              openChangelog()
              setExpanded(false)
            }}
            className="text-fg-subtle hover:text-accent px-2 pt-2 pb-1 text-left text-[11px] transition-colors"
          >
            Read Later v{isChrome ? packageData.version : '3' + packageData.version.slice(1)}
          </button>
        </Menu>
      )}
      {toaster}
    </div>
  )

  if (!tabView) return list

  return (
    <PageShell
      current="popup.html?view=tab"
      title={
        <span className="flex items-baseline gap-2">
          Saved
          {!query && !tagFilter && !isLoading && (
            <span className="text-fg-subtle text-base font-normal">{tabs.length}</span>
          )}
        </span>
      }
    >
      <div className="border-line rounded-panel border">{list}</div>
    </PageShell>
  )
}

export default Popup
