import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { readLaterDB, groupDB } = vi.hoisted(() => ({
  readLaterDB: {
    getAll: vi.fn(),
    count: vi.fn(),
    add: vi.fn(),
    get: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    getByIndex: vi.fn(),
  },
  groupDB: { getAll: vi.fn(), add: vi.fn() },
}))

vi.mock('../../helper', () => ({ readLaterDB, groupDB, iconCacheDB: { getAll: vi.fn() } }))

let onMessage

function installChrome() {
  onMessage = null
  globalThis.chrome = {
    runtime: {
      onMessage: { addListener: (fn) => (onMessage = fn) },
      onInstalled: { addListener: () => {} },
      onStartup: { addListener: () => {} },
      getPlatformInfo: (cb) => cb({ os: 'mac' }),
    },
    commands: { onCommand: { addListener: () => {} } },
    contextMenus: { create: vi.fn(), removeAll: vi.fn(), onClicked: { addListener: () => {} } },
    storage: {
      local: { get: vi.fn().mockResolvedValue({ synced: true }), set: vi.fn() },
      onChanged: { addListener: () => {} },
    },
    action: {
      setBadgeBackgroundColor: () => {},
      setBadgeText: () => {},
      setBadgeTextColor: () => {},
    },
    tabs: { query: () => {}, create: () => {}, onUpdated: { addListener: () => {} } },
  }
}

const send = (message) =>
  new Promise((resolve) => {
    onMessage(message, {}, resolve)
  })

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  installChrome()
  readLaterDB.count.mockResolvedValue(0)
})

afterEach(() => {
  delete globalThis.chrome
})

describe('a failed startup does not poison search for the worker lifetime', () => {
  it('a one-off startup failure is invisible by the first search', async () => {
    readLaterDB.getAll
      .mockRejectedValueOnce(new Error('UnknownError'))
      .mockResolvedValue([{ id: 1, url: 'https://x.com', title: 'Saved page' }])

    await import('../index')
    await vi.waitFor(() => expect(readLaterDB.getAll).toHaveBeenCalled())

    const response = await send({ type: 'search_tabs', query: '' })
    expect(response.success).toBe(true)
    expect(response.tabs).toHaveLength(1)
  })

  it('recovers on the next search after a failed one', async () => {
    readLaterDB.getAll
      .mockRejectedValueOnce(new Error('UnknownError'))
      .mockRejectedValueOnce(new Error('UnknownError'))
      .mockResolvedValue([{ id: 1, url: 'https://x.com', title: 'Saved page' }])

    await import('../index')
    await vi.waitFor(() => expect(readLaterDB.getAll).toHaveBeenCalled())

    const first = await send({ type: 'search_tabs', query: '' })
    expect(first.success).toBe(false)

    // Before the fix this stayed false for the whole worker lifetime, and the popup
    // rendered it as "No saved tabs yet".
    const second = await send({ type: 'search_tabs', query: '' })
    expect(second.success).toBe(true)
    expect(second.tabs).toHaveLength(1)
  })

  it('keeps serving once startup has succeeded', async () => {
    readLaterDB.getAll.mockResolvedValue([{ id: 1, url: 'https://x.com', title: 'Saved page' }])

    await import('../index')
    await vi.waitFor(() => expect(readLaterDB.getAll).toHaveBeenCalled())

    for (const query of ['', 'saved', '']) {
      expect((await send({ type: 'search_tabs', query })).success).toBe(true)
    }
  })

  it('reports the failure instead of an empty list while it keeps failing', async () => {
    readLaterDB.getAll.mockRejectedValue(new Error('UnknownError'))

    await import('../index')
    await vi.waitFor(() => expect(readLaterDB.getAll).toHaveBeenCalled())

    const response = await send({ type: 'search_tabs', query: '' })
    expect(response).toMatchObject({ success: false })
    expect(response.tabs).toBeUndefined()
  })
})
