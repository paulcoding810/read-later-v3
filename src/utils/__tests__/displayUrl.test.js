import { describe, expect, it } from 'vitest'
import { displayUrl } from '../displayUrl'

describe('displayUrl', () => {
  it('shows just the site, without www', () => {
    expect(displayUrl('https://www.example.com/a/b?c=1')).toBe('example.com')
    expect(displayUrl('https://en.wikipedia.org/wiki/Iceland')).toBe('en.wikipedia.org')
  })

  it('adds a readable path and query when asked', () => {
    expect(displayUrl('https://en.wikipedia.org/wiki/Caf%C3%A9?x=1', { withPath: true })).toBe(
      'en.wikipedia.org/wiki/Café?x=1',
    )
    expect(displayUrl('https://example.com/', { withPath: true })).toBe('example.com')
  })

  it('keeps an odd path as written and returns anything unparsable unchanged', () => {
    expect(displayUrl('https://a.com/%E0%A4%A', { withPath: true })).toBe('a.com/%E0%A4%A')
    expect(displayUrl('not a url')).toBe('not a url')
  })
})
