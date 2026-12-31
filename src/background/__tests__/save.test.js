import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { readLaterDB, groupDB } = vi.hoisted(() => ({
  readLaterDB: {
    getAll: vi.fn(),
    count: vi.fn(),
    add: vi.fn(),
    get: vi.fn(),
    delete: vi.fn(),
    getByIndex: vi.fn(),
  },
  groupDB: { getAll: vi.fn(), add: vi.fn(), getByIndex: vi.fn() },
}))

vi.mock('../../helper', () => ({ readLaterDB, groupDB, iconCacheDB: { getAll: vi.fn() } }))

let onMessage
let onTabUpdated
let onMenuClicked
let openTabs
let colors

beforeEach(async () => {
  vi.resetModules()
  vi.clearAllMocks()
  colors = []
  openTabs = []
  globalThis.chrome = {
    runtime: {
      onMessage: { addListener: (fn) => (onMessage = fn) },
      onInstalled: { addListener: () => {} },
      onStartup: { addListener: () => {} },
      getPlatformInfo: (cb) => cb({ os: 'mac' }),
    },
    commands: { onCommand: { addListener: () => {} } },
    contextMenus: {
      create: vi.fn(),
      removeAll: vi.fn((cb) => cb?.()),
      onClicked: { addListener: (fn) => (onMenuClicked = fn) },
    },
    storage: {
      local: { get: vi.fn().mockResolvedValue({ synced: true }), set: vi.fn() },
      onChanged: { addListener: () => {} },
    },
    action: {
      setBadgeBackgroundColor: vi.fn(async (details) => colors.push(details)),
      setBadgeTextColor: vi.fn(),
      setBadgeText: vi.fn(),
    },
    tabs: {
      onUpdated: { addListener: (fn) => (onTabUpdated = fn) },
      query: (query, cb) => {
        const found = openTabs.filter((t) =>
          query.highlighted ? t.highlighted : query.active ? t.active : true,
        )
        if (cb) cb(found)
        else return Promise.resolve(found)
      },
      create: vi.fn(),
      remove: vi.fn(async (ids) => {
        openTabs = openTabs.filter((t) => !ids.includes(t.id))
      }),
    },
  }
  readLaterDB.getAll.mockResolvedValue([])
  readLaterDB.count.mockResolvedValue(0)
  readLaterDB.getByIndex.mockResolvedValue(undefined)
  let nextId = 100
  readLaterDB.add.mockImplementation(async () => nextId++)

  await import('../index')
  await vi.waitFor(() => expect(readLaterDB.getAll).toHaveBeenCalled())
})

afterEach(() => {
  delete globalThis.chrome
})

const send = (message) => new Promise((resolve) => onMessage(message, {}, resolve))

const tab = (id, url, extra = {}) => ({
  id,
  url,
  title: `Tab ${id}`,
  highlighted: true,
  active: id === 1,
  windowId: 9,
  ...extra,
})

describe('ADD_TAB', () => {
  it('counts tabs that are not web pages instead of dropping them silently', async () => {
    openTabs = [tab(1, 'https://a.com'), tab(2, 'data:text/html,draft'), tab(3, 'file:///x.html')]

    const response = await send({ type: 'add_tab' })

    expect(response.result).toEqual({ saved: 1, duplicates: 0, skipped: 2, closed: 0 })
    expect(readLaterDB.add).toHaveBeenCalledTimes(1)
  })

  it('turns the badge red on a tab it could not save', async () => {
    openTabs = [tab(1, 'chrome://settings')]

    await send({ type: 'add_tab' })

    await vi.waitFor(() => expect(colors).toContainEqual({ color: '#fb2c36', tabId: 1 }))
  })

  it('saves the article behind Firefox Reader View', async () => {
    openTabs = [tab(1, 'about:reader?url=https%3A%2F%2Fx.com%2Fpost')]

    const response = await send({ type: 'add_tab' })

    expect(response.result).toMatchObject({ saved: 1, skipped: 0 })
    expect(readLaterDB.add).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'https://x.com/post', title: 'Tab 1' }),
    )
  })

  it('marks a duplicate on its own tab', async () => {
    openTabs = [tab(1, 'https://a.com'), tab(2, 'https://b.com', { active: false })]
    readLaterDB.getByIndex.mockImplementation(async (url) =>
      url === 'https://b.com' ? { id: 5, url } : undefined,
    )

    const response = await send({ type: 'add_tab' })

    expect(response.result).toMatchObject({ saved: 1, duplicates: 1 })
    await vi.waitFor(() => expect(colors).toContainEqual({ color: '#ff6900', tabId: 2 }))
  })
})

describe('ADD_TAB with close', () => {
  it('leaves tabs open when not asked to close', async () => {
    openTabs = [tab(1, 'https://a.com')]

    const response = await send({ type: 'add_tab' })

    expect(response.result.closed).toBe(0)
    expect(chrome.tabs.remove).not.toHaveBeenCalled()
  })

  it('closes saved and already-saved tabs but keeps one it could not save', async () => {
    openTabs = [
      tab(1, 'https://a.com'),
      tab(2, 'https://b.com', { active: false }),
      tab(3, 'data:text/html,draft', { active: false }),
      tab(4, 'https://other.com', { active: false, highlighted: false }),
    ]
    readLaterDB.getByIndex.mockImplementation(async (url) =>
      url === 'https://b.com' ? { id: 5, url } : undefined,
    )

    const response = await send({ type: 'add_tab', close: true })

    expect(response.result).toEqual({ saved: 1, duplicates: 1, skipped: 1, closed: 2 })
    expect(chrome.tabs.remove).toHaveBeenCalledWith([1, 2])
    expect(openTabs.map((t) => t.id)).toEqual([3, 4])
    expect(chrome.tabs.create).not.toHaveBeenCalled()
  })

  it('opens a fresh tab first rather than closing the whole window', async () => {
    openTabs = [tab(1, 'https://a.com'), tab(2, 'https://b.com', { active: false })]

    await send({ type: 'add_tab', close: true })

    expect(chrome.tabs.create).toHaveBeenCalledWith({ windowId: 9 })
    expect(chrome.tabs.create.mock.invocationCallOrder[0]).toBeLessThan(
      chrome.tabs.remove.mock.invocationCallOrder[0],
    )
  })

  it('closes nothing when nothing could be saved', async () => {
    openTabs = [tab(1, 'chrome://settings')]

    const response = await send({ type: 'add_tab', close: true })

    expect(response.result.closed).toBe(0)
    expect(chrome.tabs.remove).not.toHaveBeenCalled()
  })
})

describe('saved pages you come back to', () => {
  it('turns the badge green when a saved page finishes loading', async () => {
    readLaterDB.getByIndex.mockImplementation(async (url) =>
      url === 'https://a.com/post' ? { id: 5, url } : undefined,
    )

    onTabUpdated(7, { status: 'complete' }, { id: 7, url: 'https://a.com/post' })

    await vi.waitFor(() => expect(colors).toContainEqual({ color: '#00c950', tabId: 7 }))
  })

  it('recognises a saved article opened in Reader View', async () => {
    readLaterDB.getByIndex.mockImplementation(async (url) =>
      url === 'https://a.com/post' ? { id: 5, url } : undefined,
    )

    onTabUpdated(
      7,
      { status: 'complete' },
      { id: 7, url: 'about:reader?url=https%3A%2F%2Fa.com%2Fpost' },
    )

    await vi.waitFor(() => expect(colors).toContainEqual({ color: '#00c950', tabId: 7 }))
  })

  it('leaves unsaved pages and still-loading pages alone', async () => {
    onTabUpdated(7, { status: 'complete' }, { id: 7, url: 'https://not-saved.com' })
    onTabUpdated(8, { status: 'loading' }, { id: 8, url: 'https://a.com/post' })
    onTabUpdated(9, { status: 'complete' }, { id: 9, url: 'chrome://settings' })
    await new Promise((r) => setTimeout(r, 20))

    expect(colors.filter((c) => c.tabId)).toEqual([])
    expect(readLaterDB.getByIndex).toHaveBeenCalledTimes(1)
  })

  it('looks up the page in the popup by its address', async () => {
    const row = { id: 5, url: 'https://a.com/post', title: 'Post', date: 1, tags: ['rust'] }
    readLaterDB.getByIndex.mockImplementation(async (url) => (url === row.url ? row : undefined))

    expect((await send({ type: 'get_saved_tab', url: 'https://a.com/post' })).tab).toEqual(row)
    expect(
      (await send({ type: 'get_saved_tab', url: 'about:reader?url=https%3A%2F%2Fa.com%2Fpost' }))
        .tab,
    ).toEqual(row)
    expect((await send({ type: 'get_saved_tab', url: 'https://b.com' })).tab).toBeNull()
    expect((await send({ type: 'get_saved_tab', url: undefined })).tab).toBeNull()
  })
})

describe('badges after deleting and undoing', () => {
  const lastColour = (tabId) => colors.filter((c) => c.tabId === tabId).at(-1)?.color

  beforeEach(async () => {
    openTabs = [
      tab(1, 'https://a.com'),
      tab(2, 'https://b.com', { active: false }),
      tab(3, 'data:text/html,draft', { active: false, highlighted: false }),
    ]
    await send({ type: 'add_tab' })
    const stored = {
      100: { id: 100, url: 'https://a.com', title: 'Tab 1' },
      101: { id: 101, url: 'https://b.com', title: 'Tab 2' },
    }
    readLaterDB.get.mockImplementation(async (id) => stored[id])
    colors.length = 0
  })

  it('keeps a saved page green when a different row is deleted', async () => {
    await send({ type: 'remove_tabs', ids: [101] })

    await vi.waitFor(() => expect(lastColour(1)).toBe('#00c950'))
    expect(lastColour(2)).toBe('#2b7fff')
    expect(lastColour(3)).toBeUndefined()
  })

  it('turns a page green again when its row is undone', async () => {
    const { result } = await send({ type: 'remove_tabs', ids: [101] })
    await vi.waitFor(() => expect(lastColour(2)).toBe('#2b7fff'))

    await send({ type: 'restore_tabs', tabs: result.tabs })

    await vi.waitFor(() => expect(lastColour(2)).toBe('#00c950'))
    expect(lastColour(1)).toBe('#00c950')
  })
})

describe('right-click menu', () => {
  it('saves a link without opening it, using the link text as the title', async () => {
    onMenuClicked(
      { menuItemId: 'save-link', linkUrl: 'https://a.com/post', linkText: '  A post ' },
      tab(1, 'https://other.com'),
    )

    await vi.waitFor(() =>
      expect(readLaterDB.add).toHaveBeenCalledWith(
        expect.objectContaining({ url: 'https://a.com/post', title: 'A post' }),
      ),
    )
  })

  it('falls back to the address when a link has no text', async () => {
    onMenuClicked(
      { menuItemId: 'save-link', linkUrl: 'https://a.com/img' },
      tab(1, 'https://x.com'),
    )

    await vi.waitFor(() =>
      expect(readLaterDB.add).toHaveBeenCalledWith(
        expect.objectContaining({ url: 'https://a.com/img', title: 'https://a.com/img' }),
      ),
    )
  })

  it('does not save a link twice', async () => {
    readLaterDB.getByIndex.mockResolvedValue({ id: 5, url: 'https://a.com/post' })

    onMenuClicked(
      { menuItemId: 'save-link', linkUrl: 'https://a.com/post' },
      tab(1, 'https://x.com'),
    )

    await vi.waitFor(() =>
      expect(readLaterDB.getByIndex).toHaveBeenCalledWith('https://a.com/post'),
    )
    expect(readLaterDB.add).not.toHaveBeenCalled()
  })

  it('ignores links that are not web pages', async () => {
    onMenuClicked({ menuItemId: 'save-link', linkUrl: 'mailto:me@x.com' }, tab(1, 'https://x.com'))

    await new Promise((r) => setTimeout(r, 20))
    expect(readLaterDB.add).not.toHaveBeenCalled()
  })

  it('saves the page it was opened on and turns its badge green', async () => {
    onMenuClicked({ menuItemId: 'save-page' }, tab(4, 'https://a.com/page', { title: 'A page' }))

    await vi.waitFor(() => expect(colors).toContainEqual({ color: '#00c950', tabId: 4 }))
    expect(readLaterDB.add).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'https://a.com/page', title: 'A page' }),
    )
  })
})

describe('tracking parameters', () => {
  it('saves the address without utm and click ids', async () => {
    openTabs = [tab(1, 'https://a.com/post?id=3&utm_source=news&fbclid=x')]

    await send({ type: 'add_tab' })

    expect(readLaterDB.add).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'https://a.com/post?id=3' }),
    )
  })

  it('counts the same article from a newsletter link as a duplicate', async () => {
    readLaterDB.getByIndex.mockImplementation(async (url) =>
      url === 'https://a.com/post' ? { id: 5, url } : undefined,
    )
    openTabs = [tab(1, 'https://a.com/post?utm_campaign=weekly')]

    const response = await send({ type: 'add_tab' })

    expect(response.result).toMatchObject({ saved: 0, duplicates: 1 })
  })

  it('counts a clean link as a duplicate of an older row saved with tracking', async () => {
    const saved = { id: 5, url: 'https://a.com/post?utm_source=x', title: 'Post' }
    readLaterDB.getByIndex.mockImplementation(async (url) =>
      url === saved.url ? saved : undefined,
    )
    readLaterDB.getAll.mockResolvedValue([saved])
    vi.resetModules()
    await import('../index')
    openTabs = [tab(1, 'https://a.com/post')]

    const response = await send({ type: 'add_tab' })

    expect(response.result).toMatchObject({ saved: 0, duplicates: 1 })
  })

  it('keeps an older row saved with tracking green', async () => {
    readLaterDB.getByIndex.mockImplementation(async (url) =>
      url === 'https://a.com/post?utm_source=x' ? { id: 5, url } : undefined,
    )

    onTabUpdated(7, { status: 'complete' }, { id: 7, url: 'https://a.com/post?utm_source=x' })

    await vi.waitFor(() => expect(colors).toContainEqual({ color: '#00c950', tabId: 7 }))
  })
})

describe('saving every tab in the window', () => {
  it('saves highlighted and unhighlighted tabs but leaves pinned ones', async () => {
    openTabs = [
      tab(1, 'https://a.com'),
      tab(2, 'https://b.com', { highlighted: false, active: false }),
      tab(3, 'https://mail.com', { highlighted: false, active: false, pinned: true }),
    ]

    const response = await send({ type: 'add_tab', everyTab: true })

    expect(response.result).toMatchObject({ saved: 2, skipped: 0 })
    expect(readLaterDB.add.mock.calls.map(([row]) => row.url)).toEqual([
      'https://a.com',
      'https://b.com',
    ])
  })

  it('still saves only the highlighted tabs by default', async () => {
    openTabs = [tab(1, 'https://a.com'), tab(2, 'https://b.com', { highlighted: false })]

    const response = await send({ type: 'add_tab' })

    expect(response.result.saved).toBe(1)
  })
})
