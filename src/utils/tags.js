export const MAX_TAG_LENGTH = 32
export const MAX_TAGS = 12

export function normalizeTag(raw) {
  if (typeof raw !== 'string') return ''
  return raw
    .replace(/\p{Cc}/gu, '')
    .replace(/^#+/, '')
    .toLowerCase()
    .slice(0, MAX_TAG_LENGTH)
}

/**
 * Accepts an array, a space/comma separated string, or junk from an imported file.
 */
export function normalizeTags(value) {
  const entries = typeof value === 'string' ? [value] : Array.isArray(value) ? value : []
  const tags = new Set()

  for (const entry of entries) {
    if (typeof entry !== 'string') continue
    for (const part of entry.split(/[\s,]+/)) {
      const tag = normalizeTag(part)
      if (tag) tags.add(tag)
      if (tags.size >= MAX_TAGS) return [...tags]
    }
  }

  return [...tags]
}

export function tagCounts(rows) {
  const counts = new Map()
  for (const row of rows) {
    for (const tag of row.tags ?? []) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return [...counts.entries()]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .map(([tag]) => tag)
}

export function suggestTags(known, draft, exclude = [], limit = 5) {
  const prefix = normalizeTag(
    draft
      .split(/[\s,]+/)
      .pop()
      .replace(/^[-!]+/, ''),
  )
  const skip = new Set(exclude)
  return known
    .filter((tag) => !skip.has(tag) && tag.startsWith(prefix) && tag !== prefix)
    .slice(0, limit)
}

export function completeTag(draft, tag) {
  const match = draft.match(/^(.*?)([-!]*)([^\s,]*)$/s)
  return `${match[1]}${match[2]}${tag} `
}
