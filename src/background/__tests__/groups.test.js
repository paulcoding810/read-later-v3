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

let onMessage

beforeEach(() => {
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
  groupDB.replaceAll.mockResolvedValue(0)
})

afterEach(() => {
  delete globalThis.chrome
})

const send = (message) =>
  new Promise((resolve) => {
    onMessage(message, {}, resolve)
  })

describe('SAVE_GROUPS validates before it writes', () => {
  beforeEach(async () => {
    await import('../index')
    await vi.waitFor(() => expect(readLaterDB.getAll).toHaveBeenCalled())
  })

  it('writes a valid set in one call', async () => {
    const response = await send({
      type: 'save_groups',
      groups: [
        { name: 'work', urls: ['a'] },
        { name: 'fun', urls: [] },
      ],
    })

    expect(response.success).toBe(true)
    expect(groupDB.replaceAll).toHaveBeenCalledWith([
      { name: 'work', urls: ['a'] },
      { name: 'fun', urls: [] },
    ])
  })

  it('rejects a duplicate name without touching the store', async () => {
    const response = await send({
      type: 'save_groups',
      groups: [
        { name: 'work', urls: [] },
        { name: 'work', urls: [] },
      ],
    })

    expect(response).toMatchObject({ success: false })
    expect(response.error).toMatch(/duplicate/i)
    expect(groupDB.replaceAll).not.toHaveBeenCalled()
  })

  it('rejects a malformed group without touching the store', async () => {
    for (const groups of [
      null,
      {},
      [{ urls: [] }],
      [{ name: 'x' }],
      [{ name: 'x', urls: 'nope' }],
    ]) {
      const response = await send({ type: 'save_groups', groups })
      expect(response.success).toBe(false)
    }

    expect(groupDB.replaceAll).not.toHaveBeenCalled()
  })

  it('strips anything that is not name or urls', async () => {
    await send({ type: 'save_groups', groups: [{ name: 'work', urls: [], id: 9, junk: true }] })

    expect(groupDB.replaceAll).toHaveBeenCalledWith([{ name: 'work', urls: [] }])
  })
})
