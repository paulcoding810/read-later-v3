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
  groupDB: {
    getAll: vi.fn(),
    add: vi.fn(),
    update: vi.fn(),
    getByIndex: vi.fn(),
    replaceAll: vi.fn(),
  },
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
  groupDB.getByIndex.mockResolvedValue(undefined)

  await import('../index')
  await vi.waitFor(() => expect(readLaterDB.getAll).toHaveBeenCalled())
})

afterEach(() => {
  delete globalThis.chrome
})

const addToGroup = (name, urls) =>
  new Promise((resolve) => {
    onMessage({ type: 'add_to_group', name, urls }, {}, resolve)
  })

describe('ADD_TO_GROUP', () => {
  it('creates the group when the name is new', async () => {
    const response = await addToGroup('reading', ['https://a.com', 'https://b.com'])

    expect(response).toMatchObject({ success: true, result: { added: 2, total: 2 } })
    expect(groupDB.add).toHaveBeenCalledWith({
      name: 'reading',
      urls: ['https://a.com', 'https://b.com'],
    })
  })

  it('appends to an existing group instead of replacing it', async () => {
    groupDB.getByIndex.mockResolvedValue({ id: 4, name: 'reading', urls: ['https://a.com'] })

    const response = await addToGroup('reading', ['https://b.com'])

    // The JSON editor replaces the whole set; this must not.
    expect(groupDB.update).toHaveBeenCalledWith({
      id: 4,
      name: 'reading',
      urls: ['https://a.com', 'https://b.com'],
    })
    expect(response.result).toMatchObject({ added: 1, total: 2 })
  })

  it('does not duplicate a url the group already has', async () => {
    groupDB.getByIndex.mockResolvedValue({ id: 4, name: 'reading', urls: ['https://a.com'] })

    const response = await addToGroup('reading', ['https://a.com', 'https://a.com'])

    expect(groupDB.update).toHaveBeenCalledWith({ id: 4, name: 'reading', urls: ['https://a.com'] })
    expect(response.result).toMatchObject({ added: 0, total: 1 })
  })

  it('trims the name so a stray space cannot fork a group', async () => {
    await addToGroup('  reading  ', ['https://a.com'])

    expect(groupDB.add).toHaveBeenCalledWith({ name: 'reading', urls: ['https://a.com'] })
  })

  it('refuses an empty name or an empty selection', async () => {
    for (const [name, urls] of [
      ['', ['https://a.com']],
      ['   ', ['https://a.com']],
      [null, ['https://a.com']],
      ['reading', []],
      ['reading', null],
    ]) {
      expect((await addToGroup(name, urls)).success).toBe(false)
    }

    expect(groupDB.add).not.toHaveBeenCalled()
    expect(groupDB.update).not.toHaveBeenCalled()
  })

  it('resolves selected ids from the store, not from what the popup is showing', async () => {
    readLaterDB.get.mockImplementation(
      async (id) =>
        ({ 1: { id: 1, url: 'https://alpha.com' }, 2: { id: 2, url: 'https://beta.com' } })[id],
    )

    // Selected under two different searches: the popup's list only held one of them.
    const response = await new Promise((resolve) => {
      onMessage({ type: 'add_to_group', name: 'reading', ids: [1, 2] }, {}, resolve)
    })

    expect(response.result).toMatchObject({ added: 2, total: 2 })
    expect(groupDB.add).toHaveBeenCalledWith({
      name: 'reading',
      urls: ['https://alpha.com', 'https://beta.com'],
    })
  })

  it('skips selected ids that were deleted in the meantime', async () => {
    readLaterDB.get.mockImplementation(async (id) =>
      id === 1 ? { id: 1, url: 'https://a.com' } : undefined,
    )

    const response = await new Promise((resolve) => {
      onMessage({ type: 'add_to_group', name: 'reading', ids: [1, 99] }, {}, resolve)
    })

    expect(response.result).toMatchObject({ added: 1 })
  })
})
