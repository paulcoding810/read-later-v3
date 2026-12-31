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
    count: vi.fn(),
    add: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    getByIndex: vi.fn(),
  },
}))

vi.mock('../../helper', () => ({ readLaterDB, groupDB, iconCacheDB: { getAll: vi.fn() } }))

let rows
let groups
let onMessage

beforeEach(async () => {
  vi.resetModules()
  vi.clearAllMocks()
  rows = [
    { id: 1, url: 'https://a.com', title: 'A', tags: ['done', 'rust'] },
    { id: 2, url: 'https://b.com', title: 'B', tags: ['done'] },
    { id: 3, url: 'https://c.com', title: 'C' },
  ]
  groups = [
    { id: 7, name: 'morning', urls: ['https://a.com', 'https://b.com', 'https://c.com'] },
    { id: 8, name: 'evening', urls: ['https://d.com'] },
  ]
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
  readLaterDB.getAll.mockImplementation(async () => rows)
  readLaterDB.count.mockResolvedValue(rows.length)
  readLaterDB.get.mockImplementation(async (id) => rows.find((r) => r.id === id))
  readLaterDB.update.mockImplementation(async (next) => {
    rows = rows.map((r) => (r.id === next.id ? next : r))
  })
  groupDB.getByIndex.mockImplementation(async (name) => groups.find((g) => g.name === name))
  groupDB.update.mockImplementation(async (next) => {
    groups = groups.map((g) => (g.id === next.id ? next : g))
  })
  groupDB.delete.mockImplementation(async (id) => {
    groups = groups.filter((g) => g.id !== id)
  })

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

describe('REMOVE_TAGS', () => {
  it('removes the tag from every selected row and keeps the others', async () => {
    const response = await send({ type: 'remove_tags', ids: [1, 2, 3], tags: 'done' })

    expect(response.result).toEqual({ updated: 2, tags: ['done'] })
    expect(rows.find((r) => r.id === 1).tags).toEqual(['rust'])
  })

  it('drops the tags key rather than leaving an empty array', async () => {
    await send({ type: 'remove_tags', ids: [2], tags: 'done' })
    expect('tags' in rows.find((r) => r.id === 2)).toBe(false)
  })

  it('skips rows that never had the tag', async () => {
    await send({ type: 'remove_tags', ids: [3], tags: 'done' })
    expect(readLaterDB.update).not.toHaveBeenCalled()
  })

  it('makes the removal searchable straight away', async () => {
    await send({ type: 'remove_tags', ids: [1, 2], tags: 'done' })
    const tabs = await send({ type: 'search_tabs', query: '=done' })
    expect(tabs.tabs).toEqual([])
  })

  it('refuses an empty selection or no tags', async () => {
    expect((await send({ type: 'remove_tags', ids: [], tags: 'done' })).success).toBe(false)
    expect((await send({ type: 'remove_tags', ids: [1], tags: '  ' })).success).toBe(false)
  })
})

describe('group edits', () => {
  it('removes one URL and leaves the rest', async () => {
    const response = await send({
      type: 'remove_from_group',
      name: 'morning',
      url: 'https://b.com',
    })

    expect(response.result).toEqual({ name: 'morning', total: 2 })
    expect(groups.find((g) => g.name === 'morning').urls).toEqual([
      'https://a.com',
      'https://c.com',
    ])
    expect(groups.find((g) => g.name === 'evening').urls).toEqual(['https://d.com'])
  })

  it('reports a URL that is not in the group', async () => {
    const response = await send({
      type: 'remove_from_group',
      name: 'morning',
      url: 'https://z.com',
    })
    expect(response.success).toBe(false)
  })

  it('renames a group, trimming the new name', async () => {
    await send({ type: 'rename_group', name: 'morning', newName: '  dawn  ' })
    expect(groups.map((g) => g.name)).toEqual(['dawn', 'evening'])
  })

  it('refuses to rename onto an existing name', async () => {
    const response = await send({ type: 'rename_group', name: 'morning', newName: 'evening' })

    expect(response).toMatchObject({ success: false })
    expect(response.error).toMatch(/already exists/)
    expect(groupDB.update).not.toHaveBeenCalled()
  })

  it('deletes only the named group', async () => {
    await send({ type: 'delete_group', name: 'morning' })
    expect(groups.map((g) => g.name)).toEqual(['evening'])
  })

  it('reports an unknown group instead of failing silently', async () => {
    for (const type of ['remove_from_group', 'rename_group', 'delete_group']) {
      const response = await send({ type, name: 'nope', url: 'x', newName: 'y' })
      expect(response.success).toBe(false)
    }
  })
})

describe('UPDATE_TAB', () => {
  it('renames a saved tab, trimming the title, and keeps its tags', async () => {
    const response = await send({ type: 'update_tab', tab: { id: 1, title: '  Better name ' } })

    expect(response.success).toBe(true)
    expect(rows.find((r) => r.id === 1)).toMatchObject({
      title: 'Better name',
      tags: ['done', 'rust'],
    })
  })

  it('makes the new title searchable straight away', async () => {
    await send({ type: 'update_tab', tab: { id: 3, title: 'Quarterly taxes' } })
    const found = await send({ type: 'search_tabs', query: 'quarterly' })
    expect(found.tabs.map((t) => t.id)).toEqual([3])
  })

  it('refuses an empty title and leaves the row alone', async () => {
    const response = await send({ type: 'update_tab', tab: { id: 2, title: '   ' } })

    expect(response.success).toBe(false)
    expect(readLaterDB.update).not.toHaveBeenCalled()
  })

  it('still changes only the tags when no title is given', async () => {
    await send({ type: 'update_tab', tab: { id: 2, tags: ['x'] } })
    expect(rows.find((r) => r.id === 2)).toMatchObject({ title: 'B', tags: ['x'] })
  })
})

describe('GET_TAGS', () => {
  it('lists every tag in use, most used first', async () => {
    const response = await send({ type: 'get_tags' })
    expect(response.tags).toEqual(['done', 'rust'])
  })
})
