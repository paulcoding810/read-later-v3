import { describe, expect, it } from 'vitest'
import { summariseSave } from '../saveSummary'

describe('summariseSave', () => {
  it('confirms a plain save', () => {
    expect(summariseSave({ saved: 2 })).toEqual({
      kind: 'success',
      message: 'Saved 2 tabs',
      description: undefined,
    })
  })

  it('never calls an unsavable tab "already saved"', () => {
    const summary = summariseSave({ saved: 0, duplicates: 0, skipped: 1 })

    expect(summary.kind).toBe('error')
    expect(summary.message).toBe("This page can't be saved")
    expect(summary.message).not.toMatch(/already/i)
  })

  it('mentions tabs it skipped alongside the ones it saved', () => {
    expect(summariseSave({ saved: 2, skipped: 1 })).toMatchObject({
      kind: 'success',
      message: 'Saved 2 tabs',
      description: "1 tab can't be saved — only web pages can",
    })
  })

  it('lists duplicates and skipped tabs together', () => {
    expect(summariseSave({ saved: 1, duplicates: 2, skipped: 3 }).description).toBe(
      "2 already saved · 3 tabs can't be saved — only web pages can",
    )
  })

  it('reports duplicates, with any skipped tabs as a note', () => {
    expect(summariseSave({ duplicates: 1 })).toMatchObject({
      kind: 'info',
      message: 'Already saved',
    })
    expect(summariseSave({ duplicates: 2, skipped: 1 })).toMatchObject({
      message: 'All already saved',
      description: "1 tab can't be saved — only web pages can",
    })
  })

  it('handles an empty result', () => {
    expect(summariseSave({}).message).toBe('Nothing to save')
  })

  it('says how many tabs it closed and that unsavable ones stayed open', () => {
    expect(summariseSave({ saved: 2, duplicates: 1, skipped: 1, closed: 3 })).toMatchObject({
      message: 'Saved 2 tabs',
      description:
        "Closed 3 tabs · 1 already saved · 1 tab can't be saved — only web pages can, so left open",
    })
  })
})
