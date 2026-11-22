import { describe, expect, it } from 'vitest'
import { excludeTerms, matchesTerm, splitQuery } from '../search'

describe('splitQuery', () => {
  it('leaves a query without exclusions untouched', () => {
    expect(splitQuery('rust book')).toEqual({ positive: 'rust book', excluded: [] })
  })

  it('pulls out exclusions and keeps the rest', () => {
    expect(splitQuery('rust !book')).toEqual({ positive: 'rust', excluded: ['book'] })
  })

  it('handles an exclusion-only query', () => {
    expect(splitQuery('!done')).toEqual({ positive: '', excluded: ['done'] })
  })

  it('lowercases exclusions and accepts the !=term form', () => {
    expect(splitQuery('!Done !=Todo').excluded).toEqual(['done', 'todo'])
  })

  it('ignores a bare bang rather than poisoning the query', () => {
    expect(splitQuery('! rust')).toEqual({ positive: 'rust', excluded: [] })
  })

  it('tolerates empty and missing input', () => {
    expect(splitQuery('')).toEqual({ positive: '', excluded: [] })
    expect(splitQuery(undefined)).toEqual({ positive: '', excluded: [] })
  })
})

describe('matchesTerm', () => {
  const tab = { title: 'Rust book', url: 'https://doc.rust-lang.org', tags: ['Reading'] }

  it('matches title, url and tags case-insensitively', () => {
    expect(matchesTerm(tab, 'rust')).toBe(true)
    expect(matchesTerm(tab, 'lang.org')).toBe(true)
    expect(matchesTerm(tab, 'reading')).toBe(true)
  })

  it('does not match an unrelated term', () => {
    expect(matchesTerm(tab, 'cooking')).toBe(false)
  })

  it('treats a row with no tags as simply untagged', () => {
    expect(matchesTerm({ title: 'A', url: 'b' }, 'done')).toBe(false)
  })
})

describe('excludeTerms', () => {
  // The shape that broke under Fuse: untagged rows were dropped and a row carrying a
  // second tag survived, so `!done` returned roughly the opposite of the unread list.
  const rows = [
    { id: 1, title: 'Rust book', url: 'https://a.com/rust' },
    { id: 2, title: 'Async primer', url: 'https://b.com/async', tags: ['done'] },
    { id: 3, title: 'CSS grid', url: 'https://c.com/css' },
    { id: 4, title: 'Tokio guide', url: 'https://d.com/tok', tags: ['done', 'rust'] },
  ]

  it('keeps untagged rows', () => {
    expect(excludeTerms(rows, ['done']).map((r) => r.id)).toEqual([1, 3])
  })

  it('drops a row even when the tag it carries is not the only one', () => {
    expect(excludeTerms(rows, ['done']).map((r) => r.id)).not.toContain(4)
  })

  it('returns the input untouched when nothing is excluded', () => {
    expect(excludeTerms(rows, [])).toBe(rows)
  })

  it('applies every exclusion', () => {
    expect(excludeTerms(rows, ['done', 'css']).map((r) => r.id)).toEqual([1])
  })
})
