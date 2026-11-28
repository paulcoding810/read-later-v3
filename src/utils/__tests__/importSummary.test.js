import { describe, expect, it } from 'vitest'
import { summariseImport } from '../importSummary'

describe('summariseImport', () => {
  it('reports a clean import as success', () => {
    expect(summariseImport({ tabs: 3, groups: 1 })).toEqual({
      ok: true,
      message: 'Added 3 tabs and 1 group.',
    })
  })

  it('treats an all-duplicates import as success', () => {
    const { ok, message } = summariseImport({ duplicates: 4 })
    expect(ok).toBe(true)
    expect(message).toMatch(/already saved/)
  })

  it('never calls rejected rows "already saved"', () => {
    // The old banner read "all 20 entries were already saved" for 20 title-less rows.
    const { ok, message } = summariseImport({ rejected: 20 })
    expect(ok).toBe(false)
    expect(message).not.toMatch(/already saved/)
    expect(message).toMatch(/20 entries were unreadable/)
  })

  it('flags a partial import rather than calling it a success', () => {
    const { ok, message } = summariseImport({ tabs: 1, rejected: 19 })
    expect(ok).toBe(false)
    expect(message).toMatch(/Added 1 tab/)
    expect(message).toMatch(/19 entries were unreadable/)
  })

  it('keeps duplicates and rejects distinct in one message', () => {
    const { message } = summariseImport({ tabs: 2, duplicates: 3, rejected: 1 })
    expect(message).toMatch(/3 entries were already saved/)
    expect(message).toMatch(/1 entry was unreadable/)
  })

  it('names an empty backup as empty', () => {
    expect(summariseImport({})).toEqual({ ok: true, message: 'The backup was empty.' })
  })
})
