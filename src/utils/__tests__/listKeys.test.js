import { describe, expect, it } from 'vitest'
import { moveActive, rowToOpen } from '../listKeys'

describe('moveActive', () => {
  it('steps down from the search box into the list and stops at the last row', () => {
    expect(moveActive(-1, 'ArrowDown', 3)).toBe(0)
    expect(moveActive(2, 'ArrowDown', 3)).toBe(2)
  })

  it('steps up and back to the search box', () => {
    expect(moveActive(1, 'ArrowUp', 3)).toBe(0)
    expect(moveActive(0, 'ArrowUp', 3)).toBe(-1)
    expect(moveActive(-1, 'ArrowUp', 3)).toBe(-1)
  })

  it('stays put on an empty list and ignores other keys', () => {
    expect(moveActive(-1, 'ArrowDown', 0)).toBe(-1)
    expect(moveActive(1, 'a', 3)).toBe(1)
  })
})

describe('rowToOpen', () => {
  it('opens the highlighted row', () => {
    expect(rowToOpen(2, 5, false)).toBe(2)
  })

  it('opens the top match when searching with nothing highlighted', () => {
    expect(rowToOpen(-1, 5, true)).toBe(0)
  })

  it('opens nothing on Enter in an empty box', () => {
    expect(rowToOpen(-1, 5, false)).toBe(-1)
  })

  it('keeps a highlight inside a list that shrank', () => {
    expect(rowToOpen(4, 2, true)).toBe(1)
    expect(rowToOpen(0, 0, true)).toBe(-1)
  })
})
