import { describe, expect, it } from 'vitest'
import { linksAsMarkdown } from '../links'

describe('linksAsMarkdown', () => {
  it('writes one list item per tab', () => {
    expect(
      linksAsMarkdown([
        { title: 'A', url: 'https://a.com' },
        { title: 'B', url: 'https://b.com/x' },
      ]),
    ).toBe('- [A](https://a.com)\n- [B](https://b.com/x)')
  })

  it('escapes brackets in titles and parentheses in addresses', () => {
    expect(
      linksAsMarkdown([
        { title: 'Arrays [MDN]', url: 'https://en.wikipedia.org/wiki/Mercury_(planet)' },
      ]),
    ).toBe('- [Arrays \\[MDN\\]](https://en.wikipedia.org/wiki/Mercury_%28planet%29)')
  })

  it('falls back to the address when a title is empty', () => {
    expect(linksAsMarkdown([{ title: '', url: 'https://a.com' }])).toBe(
      '- [https://a.com](https://a.com)',
    )
  })
})
