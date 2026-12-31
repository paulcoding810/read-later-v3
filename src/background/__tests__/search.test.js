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
  groupDB: { getAll: vi.fn(), add: vi.fn(), replaceAll: vi.fn() },
}))

vi.mock('../../helper', () => ({ readLaterDB, groupDB, iconCacheDB: { getAll: vi.fn() } }))

const ROWS = [
  { id: 1, title: 'Rust book', url: 'https://a.com/rust' },
  { id: 2, title: 'Async primer', url: 'https://b.com/async', tags: ['done'] },
  { id: 3, title: 'CSS grid', url: 'https://c.com/css' },
  { id: 4, title: 'Tokio guide', url: 'https://d.com/tok', tags: ['done', 'rust'] },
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
  readLaterDB.getAll.mockResolvedValue(ROWS)
  readLaterDB.count.mockResolvedValue(ROWS.length)

  await import('../index')
  await vi.waitFor(() => expect(readLaterDB.getAll).toHaveBeenCalled())
})

afterEach(() => {
  delete globalThis.chrome
})

const search = (query) =>
  new Promise((resolve) => {
    onMessage({ type: 'search_tabs', query }, {}, (response) =>
      resolve(response.tabs.map((t) => t.id)),
    )
  })

describe('SEARCH_TABS exclusion', () => {
  it('returns the untagged rows for an exclusion-only query', async () => {
    // Handed straight to Fuse this returned [4] — a row tagged `done` — because its
    // second tag inverse-matched while untagged rows failed the key entirely.
    await expect(search('!done')).resolves.toEqual([1, 3])
  })

  it('combines a positive term with an exclusion', async () => {
    await expect(search('rust !tokio')).resolves.toEqual([1])
  })

  it('leaves a query without exclusions alone', async () => {
    await expect(search('=done')).resolves.toEqual([2, 4])
  })

  it('returns everything for an empty query', async () => {
    await expect(search('')).resolves.toEqual([1, 2, 3, 4])
  })

  it('does not strand the list on a bare bang', async () => {
    await expect(search('!')).resolves.toEqual([1, 2, 3, 4])
  })
})
