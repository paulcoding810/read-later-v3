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
  groupDB: { getAll: vi.fn(), count: vi.fn(), add: vi.fn(), update: vi.fn(), getByIndex: vi.fn() },
}))

vi.mock('../../helper', () => ({ readLaterDB, groupDB, iconCacheDB: { getAll: vi.fn() } }))

const ROWS = [
  { id: 1, url: 'https://a.com', title: 'A' },
  { id: 2, url: 'https://b.com', title: 'B', tags: ['rust'] },
  { id: 3, url: 'https://c.com', title: 'C' },
]

let onMessage

beforeEach(async () => {
  vi.resetModules()
  vi.clearAllMocks()
  onMessage = null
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
    action: { setBadgeBackgroundColor: () => {}, setBadgeText: () => {} },
    tabs: { query: () => {}, create: () => {} },
  }
  readLaterDB.getAll.mockResolvedValue(ROWS)
  readLaterDB.count.mockResolvedValue(ROWS.length)
  readLaterDB.delete.mockResolvedValue(true)
  readLaterDB.update.mockResolvedValue(1)
  readLaterDB.get.mockImplementation(async (id) => ROWS.find((r) => r.id === id))

  await import('../index')
  await vi.waitFor(() => expect(readLaterDB.getAll).toHaveBeenCalled())
})

afterEach(() => {
  delete globalThis.chrome
})

const send = (message) =>
  new Promise((resolve) => {
    onMessage(message, {}, resolve)
  })

const search = async (query = '') =>
  (await send({ type: 'search_tabs', query })).tabs.map((t) => t.id)

describe('REMOVE_TABS', () => {
  it('deletes every selected row and drops it from the list', async () => {
    const response = await send({ type: 'remove_tabs', ids: [1, 3] })

    expect(response.result).toEqual({ removed: 2 })
    expect(readLaterDB.delete).toHaveBeenCalledTimes(2)
    await expect(search()).resolves.toEqual([2])
  })

  it('keeps going when one delete fails', async () => {
    readLaterDB.delete.mockRejectedValueOnce(new Error('boom'))

    const response = await send({ type: 'remove_tabs', ids: [1, 3] })

    expect(response.result).toEqual({ removed: 1 })
  })

  it('ignores duplicate ids', async () => {
    await send({ type: 'remove_tabs', ids: [1, 1, 1] })
    expect(readLaterDB.delete).toHaveBeenCalledTimes(1)
  })

  it('refuses an empty selection', async () => {
    for (const ids of [[], null, undefined, 'nope', [NaN]]) {
      expect((await send({ type: 'remove_tabs', ids })).success).toBe(false)
    }
    expect(readLaterDB.delete).not.toHaveBeenCalled()
  })
})

describe('ADD_TAGS', () => {
  it('adds the tag to every selected row', async () => {
    const response = await send({ type: 'add_tags', ids: [1, 3], tags: 'conf' })

    expect(response.result).toMatchObject({ updated: 2, tags: ['conf'] })
    expect(readLaterDB.update).toHaveBeenCalledWith({
      id: 1,
      url: 'https://a.com',
      title: 'A',
      tags: ['conf'],
    })
  })

  it('merges with tags a row already has instead of replacing them', async () => {
    await send({ type: 'add_tags', ids: [2], tags: 'conf' })

    expect(readLaterDB.update).toHaveBeenCalledWith({
      id: 2,
      url: 'https://b.com',
      title: 'B',
      tags: ['rust', 'conf'],
    })
  })

  it('splits a multi-tag entry the same way the row editor does', async () => {
    const response = await send({ type: 'add_tags', ids: [1], tags: 'read later' })
    expect(response.result.tags).toEqual(['read', 'later'])
  })

  it('skips an id that no longer exists', async () => {
    const response = await send({ type: 'add_tags', ids: [1, 99], tags: 'conf' })
    expect(response.result.updated).toBe(1)
  })

  it('refuses an empty selection or an empty tag', async () => {
    expect((await send({ type: 'add_tags', ids: [], tags: 'x' })).success).toBe(false)
    expect((await send({ type: 'add_tags', ids: [1], tags: '   ' })).success).toBe(false)
    expect(readLaterDB.update).not.toHaveBeenCalled()
  })
})
