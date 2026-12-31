import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { iconCacheDB } = vi.hoisted(() => ({
  iconCacheDB: {
    getAll: vi.fn(),
    delete: vi.fn(),
    open: vi.fn(),
    getByIndex: vi.fn(),
    add: vi.fn(),
    update: vi.fn(),
  },
}))

vi.mock('../../helper', () => ({ iconCacheDB }))

const {
  cleanUrl,
  getIcon,
  isTabValid,
  parseTabInfo,
  resetIconCache,
  s2IconUrl,
  savableUrl,
  urlVariants,
} = await import('../tabs')

const FIREFOX = 'Mozilla/5.0 (Macintosh) Gecko/20100101 Firefox/130.0'
const CHROME = 'Mozilla/5.0 (Macintosh) AppleWebKit/537.36 Chrome/128.0 Safari/537.36'

const fresh = (domain, data) => ({
  id: domain.length,
  domain,
  data,
  timestamp: Date.now(),
  ttl: 30 * 24 * 60 * 60 * 1000,
})

let created = 0
let revoked = []

beforeEach(() => {
  vi.clearAllMocks()
  resetIconCache()
  created = 0
  revoked = []
  URL.createObjectURL = () => `blob:fake/${++created}`
  URL.revokeObjectURL = (src) => revoked.push(src)
  iconCacheDB.getAll.mockResolvedValue([])
  iconCacheDB.delete.mockResolvedValue(true)
  vi.stubGlobal('navigator', { userAgent: FIREFOX })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('s2IconUrl', () => {
  it('keys the remote fallback on the host', () => {
    expect(s2IconUrl('https://github.com/a/b?c=1')).toBe(
      'https://www.google.com/s2/favicons?sz=64&domain=github.com',
    )
  })

  it('returns an empty string rather than throwing on a bad url', () => {
    expect(s2IconUrl('not a url')).toBe('')
  })
})

describe('isTabValid', () => {
  it('accepts http(s) tabs with a title', () => {
    expect(isTabValid({ url: 'https://x.com', title: 'X' })).toBeTruthy()
    expect(isTabValid({ url: 'http://x.com', title: 'X' })).toBeTruthy()
  })

  it('rejects internal pages and untitled tabs', () => {
    expect(isTabValid({ url: 'chrome://extensions', title: 'E' })).toBeFalsy()
    expect(isTabValid({ url: 'https://x.com', title: '' })).toBeFalsy()
    expect(isTabValid({})).toBeFalsy()
  })
})

describe('savableUrl', () => {
  it('keeps web addresses as they are', () => {
    expect(savableUrl('https://x.com/a?b=1')).toBe('https://x.com/a?b=1')
    expect(savableUrl('http://x.com')).toBe('http://x.com')
  })

  it('unwraps the article behind Firefox Reader View', () => {
    expect(savableUrl('about:reader?url=https%3A%2F%2Fx.com%2Fpost%3Fid%3D3')).toBe(
      'https://x.com/post?id=3',
    )
  })

  it('refuses pages that are not on the web', () => {
    for (const url of [
      'file:///Users/me/notes.html',
      'data:text/html,hi',
      'chrome://extensions',
      'about:blank',
      'about:reader?url=file%3A%2F%2F%2Fx',
      'about:reader?nothing=1',
      'httpx://x.com',
      undefined,
    ]) {
      expect(savableUrl(url)).toBeNull()
    }
  })
})

describe('isTabValid on Reader View', () => {
  it('accepts a Reader View tab', () => {
    expect(isTabValid({ url: 'about:reader?url=https%3A%2F%2Fx.com', title: 'X' })).toBe(true)
  })
})

describe('parseTabInfo', () => {
  it('stores the article address, not the Reader View one', () => {
    expect(
      parseTabInfo({ url: 'about:reader?url=https%3A%2F%2Fx.com%2Fpost', title: 'Post' }).url,
    ).toBe('https://x.com/post')
  })

  it('keeps only the fields the store holds', () => {
    const parsed = parseTabInfo({
      url: 'https://x.com',
      title: 'X',
      id: 7,
      favIconUrl: 'data:image/png;base64,AA',
      windowId: 3,
    })

    expect(Object.keys(parsed).sort()).toEqual(['date', 'id', 'title', 'url'])
    expect(parsed).toMatchObject({ url: 'https://x.com', title: 'X', id: 7 })
  })

  it('never carries the favicon, which lives in the icon cache keyed by domain', () => {
    vi.stubGlobal('navigator', { userAgent: FIREFOX })
    const parsed = parseTabInfo({ url: 'https://x.com', title: 'X', favIconUrl: 'data:,A' })

    expect('favIconUrl' in parsed).toBe(false)
  })

  it('defaults a missing url and title to empty strings', () => {
    expect(parseTabInfo({})).toMatchObject({ url: '', title: '' })
  })

  it('stamps the current time', () => {
    const before = Date.now()
    expect(parseTabInfo({ url: 'https://x.com', title: 'X' }).date).toBeGreaterThanOrEqual(before)
  })
})

describe('getIcon memoisation', () => {
  it('reads the store once across many rows on many domains', async () => {
    iconCacheDB.getAll.mockResolvedValue([
      fresh('github.com', new ArrayBuffer(8)),
      fresh('fusejs.io', new ArrayBuffer(8)),
      fresh('rust-lang.org', new ArrayBuffer(8)),
    ])
    const urls = ['github.com', 'fusejs.io', 'rust-lang.org'].flatMap((domain) =>
      Array.from({ length: 10 }, (_, i) => `https://${domain}/page/${i}`),
    )

    await Promise.all(urls.map(getIcon))

    // One read for thirty rows spanning three domains, not one read per domain.
    expect(iconCacheDB.getAll).toHaveBeenCalledTimes(1)
  })

  it('creates one object url per domain, shared by every row', async () => {
    iconCacheDB.getAll.mockResolvedValue([
      fresh('github.com', new ArrayBuffer(8)),
      fresh('fusejs.io', new ArrayBuffer(8)),
    ])
    const urls = ['github.com', 'fusejs.io'].flatMap((domain) =>
      Array.from({ length: 20 }, (_, i) => `https://${domain}/page/${i}`),
    )

    const results = await Promise.all(urls.map(getIcon))

    expect(created).toBe(2)
    expect(new Set(results).size).toBe(2)
    expect(new Set(results.slice(0, 20)).size).toBe(1)
  })

  it('fetches once on Chrome, caches it, and resolves to a single object url', async () => {
    vi.stubGlobal('navigator', { userAgent: CHROME })
    iconCacheDB.getAll.mockResolvedValue([])
    iconCacheDB.getByIndex.mockResolvedValue(undefined)
    iconCacheDB.add.mockResolvedValue(11)
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      blob: async () => ({ arrayBuffer: async () => new ArrayBuffer(8) }),
    })
    vi.stubGlobal('fetch', fetchSpy)

    const urls = Array.from({ length: 10 }, (_, i) => `https://new.com/page/${i}`)
    const results = await Promise.all(urls.map(getIcon))

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(iconCacheDB.add).toHaveBeenCalledTimes(1)
    expect(created).toBe(1)
    expect(new Set(results).size).toBe(1)
  })

  it('returns a stored data url as-is, with no object url', async () => {
    const dataUrl = 'data:image/png;base64,AAAA'
    iconCacheDB.getAll.mockResolvedValue([fresh('fusejs.io', dataUrl)])

    await expect(getIcon('https://fusejs.io/api')).resolves.toBe(dataUrl)
    expect(created).toBe(0)
  })

  it('drops an expired entry and falls back to the remote icon', async () => {
    iconCacheDB.getAll.mockResolvedValue([
      { id: 3, domain: 'stale.com', data: new ArrayBuffer(8), timestamp: 0, ttl: 1 },
    ])

    await expect(getIcon('https://stale.com/x')).resolves.toBe(s2IconUrl('https://stale.com/x'))
    expect(iconCacheDB.delete).toHaveBeenCalledWith(3)
  })

  it('falls back without fetching on Firefox when the domain is uncached', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)

    await expect(getIcon('https://new.com/x')).resolves.toBe(s2IconUrl('https://new.com/x'))
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('resolves to an empty string for an unparseable url', async () => {
    await expect(getIcon('not a url')).resolves.toBe('')
  })
})

describe('resetIconCache', () => {
  it('revokes the object urls it handed out', async () => {
    iconCacheDB.getAll.mockResolvedValue([fresh('github.com', new ArrayBuffer(8))])
    const src = await getIcon('https://github.com/a')

    resetIconCache()

    expect(revoked).toEqual([src])
  })

  it('re-reads the store afterwards, so clearing the cache takes effect', async () => {
    iconCacheDB.getAll.mockResolvedValue([fresh('github.com', new ArrayBuffer(8))])
    await getIcon('https://github.com/a')

    resetIconCache()
    iconCacheDB.getAll.mockResolvedValue([])
    const after = await getIcon('https://github.com/a')

    expect(iconCacheDB.getAll).toHaveBeenCalledTimes(2)
    expect(after).toBe(s2IconUrl('https://github.com/a'))
  })
})

describe('cleanUrl', () => {
  it('drops utm and click-tracking parameters but keeps the rest', () => {
    expect(
      cleanUrl('https://a.com/post?id=7&utm_source=news&UTM_Medium=mail&fbclid=x&gclid=y#part'),
    ).toBe('https://a.com/post?id=7#part')
  })

  it('leaves an address without tracking exactly as it was', () => {
    expect(cleanUrl('https://a.com/p?q=a+b&page=2')).toBe('https://a.com/p?q=a+b&page=2')
    expect(cleanUrl('https://a.com/p?')).toBe('https://a.com/p?')
  })

  it('keeps the other parameters exactly as written', () => {
    expect(cleanUrl('https://a.com/?two&utm_source=x&q=a%20b+c')).toBe(
      'https://a.com/?two&q=a%20b+c',
    )
  })

  it('drops the question mark when only tracking was there', () => {
    expect(cleanUrl('https://a.com/post?utm_campaign=x')).toBe('https://a.com/post')
  })
})

describe('urlVariants', () => {
  it('tries the clean address first, then the original', () => {
    expect(urlVariants('https://a.com/p?utm_source=x')).toEqual([
      'https://a.com/p',
      'https://a.com/p?utm_source=x',
    ])
  })

  it('gives nothing for pages that cannot be saved', () => {
    expect(urlVariants('chrome://settings')).toEqual([])
  })

  it('saves the clean address from a tab', () => {
    expect(parseTabInfo({ url: 'https://a.com/p?utm_source=x', title: 'P' }).url).toBe(
      'https://a.com/p',
    )
  })
})
