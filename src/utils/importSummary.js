const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`

export function summariseImport({ tabs = 0, groups = 0, duplicates = 0, rejected = 0 }) {
  const added = [tabs && plural(tabs, 'tab', 'tabs'), groups && plural(groups, 'group', 'groups')]
    .filter(Boolean)
    .join(' and ')

  const notes = [
    duplicates && `${plural(duplicates, 'entry was', 'entries were')} already saved`,
    rejected && `${plural(rejected, 'entry was', 'entries were')} unreadable and not imported`,
  ].filter(Boolean)

  if (!added) {
    if (rejected) {
      return { ok: false, message: `Nothing was imported — ${notes.join(', and ')}.` }
    }
    if (duplicates) return { ok: true, message: `Nothing new to add — ${notes[0]}.` }
    return { ok: true, message: 'The backup was empty.' }
  }

  const tail = notes.length ? ` ${notes.join('; ')}.` : ''
  return { ok: rejected === 0, message: `Added ${added}.${tail}` }
}
