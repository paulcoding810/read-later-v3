import { afterEach, describe, expect, it, vi } from 'vitest'
import IndexedDBWrapper from '../IDB'

const settleWithin = (promise, ms = 200) =>
  Promise.race([
    promise.then(
      () => 'resolved',
      () => 'rejected',
    ),
    new Promise((resolve) => setTimeout(() => resolve('pending'), ms)),
  ])

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('IDB rejects rather than hanging', () => {
  it('rejects when opening the database fails', async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        const request = {}
        setTimeout(() => request.onerror?.({ target: { error: new Error('backing store') } }), 0)
        return request
      },
    })
    const db = new IndexedDBWrapper('X', 'x', 1, [])

    await expect(settleWithin(db.getAll())).resolves.toBe('rejected')
  })

  it('rejects when the transaction throws on a closing connection', async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        const request = {}
        setTimeout(
          () =>
            request.onsuccess?.({
              target: {
                result: {
                  transaction: () => {
                    throw new Error('InvalidStateError')
                  },
                },
              },
            }),
          0,
        )
        return request
      },
    })
    const db = new IndexedDBWrapper('X', 'x', 1, [])

    // Before the fix this promise never settled, so `ready` never settled either and
    // SEARCH_TABS never called sendResponse.
    await expect(settleWithin(db.getAll())).resolves.toBe('rejected')
  })

  it('still rejects on a failing request', async () => {
    vi.stubGlobal('indexedDB', {
      open: () => {
        const request = {}
        setTimeout(
          () =>
            request.onsuccess?.({
              target: {
                result: {
                  transaction: () => ({
                    objectStore: () => ({
                      getAll: () => {
                        const req = {}
                        setTimeout(() => req.onerror?.(), 0)
                        req.error = new Error('UnknownError')
                        return req
                      },
                    }),
                  }),
                },
              },
            }),
          0,
        )
        return request
      },
    })
    const db = new IndexedDBWrapper('X', 'x', 1, [])

    await expect(db.getAll()).rejects.toThrow('UnknownError')
  })
})
