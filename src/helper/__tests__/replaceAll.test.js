import { beforeEach, describe, expect, it } from 'vitest'
import IndexedDBWrapper from '../IDB'

// A store whose unique index rejects a duplicate name, with transaction semantics:
// an aborted transaction rolls back everything done inside it.
function fakeIndexedDB(initial) {
  let committed = [...initial]

  return {
    rows: () => committed,
    open: () => {
      const request = {}
      setTimeout(() => {
        request.onsuccess?.({
          target: {
            result: {
              transaction() {
                let working = [...committed]
                let failed = null
                const tx = {
                  objectStore: () => ({
                    clear: () => {
                      working = []
                    },
                    add: (record) => {
                      if (working.some((r) => r.name === record.name)) {
                        failed = new Error('ConstraintError')
                      } else {
                        working.push(record)
                      }
                    },
                  }),
                }
                setTimeout(() => {
                  if (failed) {
                    tx.error = failed
                    tx.onabort?.()
                  } else {
                    committed = working
                    tx.oncomplete?.()
                  }
                }, 0)
                return tx
              },
            },
          },
        })
      }, 0)
      return request
    },
  }
}

let fake

beforeEach(() => {
  fake = fakeIndexedDB([
    { name: 'work', urls: [] },
    { name: 'fun', urls: [] },
    { name: 'news', urls: [] },
  ])
  globalThis.indexedDB = fake
})

describe('replaceAll is atomic', () => {
  it('swaps the whole store when every record is valid', async () => {
    const db = new IndexedDBWrapper('Group', 'groups', 1, [])

    await db.replaceAll([
      { name: 'work', urls: ['a'] },
      { name: 'reading', urls: [] },
    ])

    expect(fake.rows().map((r) => r.name)).toEqual(['work', 'reading'])
  })

  it('keeps every existing group when a duplicate name aborts the write', async () => {
    const db = new IndexedDBWrapper('Group', 'groups', 1, [])

    // The exact case that used to destroy everything after the colliding entry.
    await expect(
      db.replaceAll([
        { name: 'work', urls: [] },
        { name: 'work', urls: [] },
      ]),
    ).rejects.toThrow()

    expect(fake.rows().map((r) => r.name)).toEqual(['work', 'fun', 'news'])
  })
})
