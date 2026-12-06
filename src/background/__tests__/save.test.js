import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { readLaterDB, groupDB } = vi.hoisted(() => ({
  readLaterDB: {
    getAll: vi.fn(),
    count: vi.fn(),
    add: vi.fn(),
    get: vi.fn(),
    getByIndex: vi.fn(),
  },
  groupDB: { getAll: vi.fn(), add: vi.fn(), getByIndex: vi.fn() },
}))

vi.mock('../../helper', () => ({ readLaterDB, groupDB, iconCacheDB: { getAll: vi.fn() } }))

let onMessage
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
      query: (query, cb) => {
        const found = openTabs.filter((t) => (query.highlighted ? t.highlighted : t.active))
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

    expect(response.result).toEqual({ saved: 1, duplicates: 0, skipped: 2 })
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
