import { describe, expect, it } from 'vitest'
import { parseCsv, parseImportFile } from '../importFormats'

describe('parseCsv', () => {
  it('handles quoted commas, escaped quotes and CRLF line ends', () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi"""\r\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
    ])
  })

  it('keeps a line break inside quotes', () => {
    expect(parseCsv('t\n"line one\nline two"')).toEqual([['t'], ['line one\nline two']])
  })
})

describe('parseImportFile', () => {
  it('passes a Read Later backup through untouched', () => {
    const backup = { read_later: [{ url: 'https://a.com', title: 'A' }] }
    expect(parseImportFile('backup.json', JSON.stringify(backup))).toEqual({
      format: 'backup',
      data: backup,
    })
  })

  it('reports broken JSON by file name', () => {
    expect(() => parseImportFile('x.json', '{ nope')).toThrow('x.json is not valid JSON')
  })

  it('reads a Pocket CSV export with its dates and tags', () => {
    const csv = [
      'title,url,time_added,tags,status',
      '"Grid, explained",https://a.com/grid,1700000000,css|frontend,unread',
      ',https://b.com/untitled,1700000100,,archive',
    ].join('\n')

    expect(parseImportFile('part_000000.csv', csv)).toEqual({
      format: 'csv',
      data: {
        read_later: [
          {
            url: 'https://a.com/grid',
            title: 'Grid, explained',
            date: 1700000000000,
            tags: ['css', 'frontend'],
          },
          { url: 'https://b.com/untitled', title: 'https://b.com/untitled', date: 1700000100000 },
        ],
      },
      ignored: 0,
    })
  })

  it('refuses a CSV with no url column', () => {
    expect(() => parseImportFile('list.csv', 'name,link\nA,https://a.com')).toThrow(
      'no "url" column',
    )
  })

  it('reads a browser bookmarks export and skips links that are not web pages', () => {
    const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
      <DL><p>
        <DT><A HREF="https://a.com/?q=1&amp;r=2" ADD_DATE="1700000000" TAGS="read,later">Tom &amp; Jerry</A>
        <DT><A HREF="javascript:alert(1)">Bookmarklet</A>
        <DT><A HREF="place:sort=8">Recent</A>
      </DL>`

    expect(parseImportFile('bookmarks.html', html)).toEqual({
      format: 'html',
      data: {
        read_later: [
          {
            url: 'https://a.com/?q=1&r=2',
            title: 'Tom & Jerry',
            date: 1700000000000,
            tags: ['read', 'later'],
          },
        ],
      },
      ignored: 2,
    })
  })

  it('reads the Pocket HTML export too', () => {
    const html = `<ul><li><a href="https://a.com/post" time_added="1700000000" tags="x">Post</a></li></ul>`
    expect(parseImportFile('ril_export.html', html).data.read_later).toEqual([
      { url: 'https://a.com/post', title: 'Post', date: 1700000000000, tags: ['x'] },
    ])
  })

  it('names the file it cannot read', () => {
    expect(() => parseImportFile('notes.txt', 'just some words')).toThrow(
      'notes.txt is not a Read Later backup',
    )
  })
})
