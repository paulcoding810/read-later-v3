import { describe, expect, it } from 'vitest'
import { absoluteDate, relativeDate } from '../date'

const NOW = new Date('2026-06-15T12:00:00Z').getTime()
const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

describe('relativeDate', () => {
  it('scales to the largest sensible unit', () => {
    expect(relativeDate(NOW - 30 * SECOND, NOW)).toMatch(/30/)
    expect(relativeDate(NOW - 5 * MINUTE, NOW)).toMatch(/5/)
    expect(relativeDate(NOW - 3 * HOUR, NOW)).toMatch(/3/)
    expect(relativeDate(NOW - 3 * DAY, NOW)).toMatch(/3/)
    expect(relativeDate(NOW - 182 * DAY, NOW)).toMatch(/6/)
  })

  it('reads naturally for a single day', () => {
    expect(relativeDate(NOW - DAY, NOW)).toMatch(/yesterday/i)
  })

  it('distinguishes a recent save from a very old one', () => {
    expect(relativeDate(NOW - 2 * DAY, NOW)).not.toBe(relativeDate(NOW - 600 * DAY, NOW))
  })

  it('returns an empty string rather than throwing on a missing or bad date', () => {
    for (const value of [undefined, null, '', 'nonsense', NaN, {}]) {
      expect(relativeDate(value, NOW)).toBe('')
    }
  })

  it('never renders the word Invalid', () => {
    expect(relativeDate(undefined, NOW)).not.toMatch(/invalid/i)
  })
})

describe('absoluteDate', () => {
  it('formats a real timestamp', () => {
    expect(absoluteDate(NOW)).toMatch(/2026/)
  })

  it('returns an empty string for a missing or bad date', () => {
    for (const value of [undefined, null, 'nonsense', NaN]) {
      expect(absoluteDate(value)).toBe('')
    }
  })
})
