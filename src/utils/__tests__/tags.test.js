import { describe, expect, it } from 'vitest'
import {
  MAX_TAGS,
  MAX_TAG_LENGTH,
  completeTag,
  normalizeTag,
  normalizeTags,
  suggestTags,
  tagCounts,
} from '../tags'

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

describe('tagCounts', () => {
  it('lists the most used tags first, then alphabetically', () => {
    const rows = [{ tags: ['b', 'a'] }, { tags: ['b'] }, {}, { tags: ['c', 'a'] }, { tags: ['b'] }]
    expect(tagCounts(rows)).toEqual(['b', 'a', 'c'])
  })
})

describe('suggestTags', () => {
  const known = ['frontend', 'finance', 'fun', 'css', 'food']

  it('suggests tags that start with what you typed, most used first', () => {
    expect(suggestTags(known, 'f')).toEqual(['frontend', 'finance', 'fun', 'food'])
    expect(suggestTags(known, 'FIN')).toEqual(['finance'])
  })

  it('leaves out tags the row already has and an exact match', () => {
    expect(suggestTags(known, 'f', ['fun'])).toEqual(['frontend', 'finance', 'food'])
    expect(suggestTags(known, 'css')).toEqual([])
  })

  it('works on the last word, and after a removal dash', () => {
    expect(suggestTags(known, 'css fr')).toEqual(['frontend'])
    expect(suggestTags(known, '-fo')).toEqual(['food'])
  })

  it('shows the most used tags before you type, up to the limit', () => {
    expect(suggestTags(known, '', [], 2)).toEqual(['frontend', 'finance'])
  })
})

describe('completeTag', () => {
  it('replaces the word being typed and keeps the rest', () => {
    expect(completeTag('css fr', 'frontend')).toBe('css frontend ')
    expect(completeTag('-fo', 'food')).toBe('-food ')
    expect(completeTag('', 'css')).toBe('css ')
  })
})
