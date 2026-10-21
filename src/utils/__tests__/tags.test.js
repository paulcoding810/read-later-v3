import { describe, expect, it } from 'vitest'
import { MAX_TAGS, MAX_TAG_LENGTH, normalizeTag, normalizeTags } from '../tags'

describe('normalizeTag', () => {
  it('lowercases', () => {
    expect(normalizeTag('Work')).toBe('work')
  })

  it('strips a leading hash so #rust and rust are one tag', () => {
    expect(normalizeTag('#rust')).toBe('rust')
    expect(normalizeTag('###rust')).toBe('rust')
  })

  it('truncates rather than rejecting an over-long tag', () => {
    expect(normalizeTag('x'.repeat(100))).toHaveLength(MAX_TAG_LENGTH)
  })

  it('returns an empty string for a non-string', () => {
    for (const value of [42, null, undefined, {}, []]) {
      expect(normalizeTag(value)).toBe('')
    }
  })
})

describe('normalizeTags', () => {
  it('splits on spaces', () => {
    expect(normalizeTags('search docs js')).toEqual(['search', 'docs', 'js'])
  })

  it('splits on commas and collapses runs of whitespace', () => {
    expect(normalizeTags('  Rust,  WASM ')).toEqual(['rust', 'wasm'])
    expect(normalizeTags('a\tb\nc')).toEqual(['a', 'b', 'c'])
  })

  it('dedupes case-insensitively, keeping first-seen order', () => {
    expect(normalizeTags(['B', 'a', 'b', 'A'])).toEqual(['b', 'a'])
  })

  it('drops empties', () => {
    expect(normalizeTags(['', '   ', ','])).toEqual([])
  })

  it('caps the number of tags', () => {
    const many = Array.from({ length: 500 }, (_, i) => `t${i}`)
    expect(normalizeTags(many)).toHaveLength(MAX_TAGS)
  })

  it('is total — never throws, always returns an array', () => {
    for (const value of [42, null, undefined, {}, true, [7, null, {}]]) {
      expect(normalizeTags(value)).toEqual([])
    }
  })

  it('ignores non-string entries mixed into an array', () => {
    expect(normalizeTags(['A', 'a', '', 7, null, '  '])).toEqual(['a'])
  })

  it('is idempotent, so both ends can normalize independently', () => {
    for (const value of ['a B a', '#X, y', ['One', 'one two']]) {
      const once = normalizeTags(value)
      expect(normalizeTags(once)).toEqual(once)
    }
  })
})
