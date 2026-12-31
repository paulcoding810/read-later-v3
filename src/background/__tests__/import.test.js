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
  readLaterDB.getAll.mockResolvedValue([])
  readLaterDB.count.mockResolvedValue(0)
  readLaterDB.getByIndex.mockImplementation(async (url) =>
    url === 'https://dup.com' ? { id: 1, url } : null,
  )
  await import('../index')
  await vi.waitFor(() => expect(readLaterDB.getAll).toHaveBeenCalled())
})

afterEach(() => {
  delete globalThis.chrome
})

const importData = (data) =>
  new Promise((resolve) => {
    onMessage({ type: 'import_data', data }, {}, resolve)
  })

describe('IMPORT_DATA', () => {
  it('rejects valid JSON that is not a backup instead of reporting zero success', async () => {
    for (const data of [{}, [], { list: { a: 1 } }, ['https://a.com']]) {
      expect((await importData(data)).success).toBe(false)
    }
  })

  it('counts title-less rows as rejected, not as already saved', async () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({ url: `https://a${i}.com` }))
    const response = await importData({ read_later: rows })

    expect(response.result).toMatchObject({ tabs: 0, duplicates: 0, rejected: 20 })
    expect(readLaterDB.add).not.toHaveBeenCalled()
  })

  it('separates duplicates from rejects', async () => {
    const response = await importData({
      read_later: [
        { url: 'https://dup.com', title: 'Dup' },
        { url: 'https://new.com', title: 'New' },
        { url: 'https://broken.com' },
      ],
    })

    expect(response.result).toMatchObject({ tabs: 1, duplicates: 1, rejected: 1 })
  })

  it('still accepts the legacy groups map', async () => {
    const response = await importData({ groups: { rust: ['https://a.com'] } })
    expect(response.result).toMatchObject({ groups: 1, rejected: 0 })
  })
})

describe('IMPORT_DATA and tracking parameters', () => {
  it('treats a clean address as already saved when the saved row has tracking', async () => {
    const saved = { id: 1, url: 'https://news.com/story?id=7&utm_source=twitter', title: 'S' }
    readLaterDB.getByIndex.mockImplementation(async (url) => (url === saved.url ? saved : null))
    readLaterDB.getAll.mockResolvedValue([saved])
    vi.resetModules()
    await import('../index')

    const response = await importData({
      read_later: [{ url: 'https://news.com/story?id=7', title: 'Story' }],
    })

    expect(response.result).toMatchObject({ tabs: 0, duplicates: 1 })
    expect(readLaterDB.add).not.toHaveBeenCalled()
  })

  it('treats an address with tracking as already saved when the saved row is clean', async () => {
    readLaterDB.getByIndex.mockImplementation(async (url) =>
      url === 'https://news.com/story?id=7' ? { id: 1, url } : null,
    )

    const response = await importData({
      read_later: [{ url: 'https://news.com/story?id=7&utm_source=twitter', title: 'Story' }],
    })

    expect(response.result).toMatchObject({ tabs: 0, duplicates: 1 })
    expect(readLaterDB.add).not.toHaveBeenCalled()
  })
})

it('stores the clean address for a new page', async () => {
  await importData({
    read_later: [{ url: 'https://new.com/a?utm_medium=mail&p=2', title: 'A' }],
  })

  expect(readLaterDB.add).toHaveBeenCalledWith(
    expect.objectContaining({ url: 'https://new.com/a?p=2' }),
  )
})
