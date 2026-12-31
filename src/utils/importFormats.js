import { urlVariants } from './tabs'

export function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (char === '"') {
        quoted = false
      } else {
        field += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += char
    }
  }
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((cell) => cell.trim()))
}

const toMillis = (seconds) => {
  const n = Number(seconds)
  return Number.isFinite(n) && n > 0 ? n * 1000 : undefined
}

const splitTags = (value, separator) =>
  (value ?? '')
    .split(separator)
    .map((tag) => tag.trim())
    .filter(Boolean)

function entry({ url, title, date, tags }) {
  const target = urlVariants(url?.trim())[0]
  if (!target) return null
  return {
    url: target,
    title: title?.trim() || target,
    ...(date && { date }),
    ...(tags?.length && { tags }),
  }
}

function fromCsv(text) {
  const [header, ...lines] = parseCsv(text)
  const column = (name) => header.findIndex((cell) => cell.trim().toLowerCase() === name)
  const url = column('url')
  if (url < 0) throw new Error('This CSV file has no "url" column')
  const title = column('title')
  const added = column('time_added')
  const tags = column('tags')

  return lines.map((cells) =>
    entry({
      url: cells[url],
      title: cells[title],
      date: toMillis(cells[added]),
      tags: splitTags(cells[tags], '|'),
    }),
  )
}

const decode = (html) =>
  html
    .replace(/<[^>]*>/g, '')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')

function fromHtml(text) {
  const links = [...text.matchAll(/<a\s([^>]*)>([\s\S]*?)<\/a>/gi)]
  return links.map(([, attributes, inner]) => {
    const attribute = (name) =>
      attributes.match(new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`, 'i'))?.[1] ??
      attributes.match(new RegExp(`\\b${name}\\s*=\\s*'([^']*)'`, 'i'))?.[1]
    return entry({
      url: decode(attribute('href') ?? ''),
      title: decode(inner),
      date: toMillis(attribute('add_date') ?? attribute('time_added')),
      tags: splitTags(decode(attribute('tags') ?? ''), ','),
    })
  })
}

export function parseImportFile(name, text) {
  const trimmed = text.trimStart()
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return { format: 'backup', data: JSON.parse(text) }
    } catch {
      throw new Error(`${name} is not valid JSON`)
    }
  }

  let format
  let rows
  if (/\.csv$/i.test(name) || /^[^\n]*\burl\b/i.test(trimmed.split('\n')[0] ?? '')) {
    format = 'csv'
    rows = fromCsv(text)
  } else if (/<a\s/i.test(text)) {
    format = 'html'
    rows = fromHtml(text)
  } else {
    throw new Error(
      `${name} is not a Read Later backup, a Pocket export or a bookmarks file this can read`,
    )
  }

  const valid = rows.filter(Boolean)
  return { format, data: { read_later: valid }, ignored: rows.length - valid.length }
}
