import { describe, expect, it } from 'vitest'
import { byOldest } from '../order'

describe('byOldest', () => {
  it('puts the oldest saved date first, even after a restore gave rows new ids', () => {
    const tabs = [
      { id: 9, date: 300 },
      { id: 10, date: 100 },
      { id: 11, date: 200 },
    ]
    expect(byOldest(tabs).map((t) => t.id)).toEqual([10, 11, 9])
  })

  it('keeps id order for rows saved at the same moment, and leaves the input alone', () => {
    const tabs = [{ id: 2, date: 5 }, { id: 1, date: 5 }, { id: 3 }]
    expect(byOldest(tabs).map((t) => t.id)).toEqual([3, 1, 2])
    expect(tabs.map((t) => t.id)).toEqual([2, 1, 3])
  })
})
