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

let onInstalled

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  onInstalled = null
  globalThis.chrome = {
    runtime: {
      onMessage: { addListener: () => {} },
      onInstalled: { addListener: (fn) => (onInstalled = fn) },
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
  groupDB.count.mockResolvedValue(0)
})

afterEach(() => {
  delete globalThis.chrome
})

describe('dev fixtures are only seeded into an empty store', () => {
  it('seeds on a fresh install', async () => {
    await import('../index')
    await onInstalled({ reason: 'install' })

    expect(groupDB.add).toHaveBeenCalled()
    expect(readLaterDB.add).toHaveBeenCalled()
  })

  it('does not re-seed when the stores already hold data', async () => {
    groupDB.count.mockResolvedValue(3)
    readLaterDB.count.mockResolvedValue(8)

    await import('../index')
    // Reloading an unpacked extension fires onInstalled again; re-adding the fixtures
    // used to throw ConstraintError against the unique nameIndex and urlIndex.
    await onInstalled({ reason: 'update' })

    expect(groupDB.add).not.toHaveBeenCalled()
    expect(readLaterDB.add).not.toHaveBeenCalled()
  })

  it('swallows a seeding failure rather than rejecting the listener', async () => {
    groupDB.add.mockRejectedValue(new Error('ConstraintError'))

    await import('../index')

    await expect(onInstalled({ reason: 'install' })).resolves.not.toThrow()
  })
})
