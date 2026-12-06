import { afterEach, beforeEach, expect, it, vi } from 'vitest'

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

let colors

beforeEach(async () => {
  vi.resetModules()
  vi.clearAllMocks()
  colors = []
  globalThis.chrome = {
    runtime: {
      onMessage: { addListener: () => {} },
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
      query: (_, cb) =>
        cb([{ id: 5, url: 'https://new.com', title: 'New', favIconUrl: 'data:image/png;base64,' }]),
    },
  }
  readLaterDB.count.mockResolvedValue(3)
  readLaterDB.getByIndex.mockResolvedValue(undefined)
  readLaterDB.add.mockResolvedValue(9)
})

afterEach(() => {
  delete globalThis.chrome
})

it('uses the default blue as the badge colour for every tab', async () => {
  readLaterDB.getAll.mockResolvedValue([])

  await import('../index')
  await vi.waitFor(() => expect(chrome.action.setBadgeText).toHaveBeenCalled())

  expect(colors[0]).toEqual({ color: '#2b7fff' })
})
