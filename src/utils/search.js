/**
 * Fuse's inverse patterns require every key to match, so a row missing `tags` is
 * dropped while a row carrying a second tag survives — the opposite of what `!term`
 * should do. Pull the exclusions out and apply them ourselves.
 */
export function splitQuery(query) {
  const excluded = []
  const positive = []

  for (const token of (query ?? '').split(/\s+/)) {
    if (!token || token === '!') continue

    if (token.startsWith('!')) {
      const term = token.replace(/^!=?/, '').toLowerCase()
      if (term) excluded.push(term)
    } else {
      positive.push(token)
    }
  }

  return { positive: positive.join(' '), excluded }
}

export function matchesTerm(tab, term) {
  if (tab.title?.toLowerCase().includes(term)) return true
  if (tab.url?.toLowerCase().includes(term)) return true
  return (tab.tags ?? []).some((tag) => tag.toLowerCase().includes(term))
}

export function excludeTerms(tabs, excluded) {
  if (excluded.length === 0) return tabs
  return tabs.filter((tab) => !excluded.some((term) => matchesTerm(tab, term)))
}
