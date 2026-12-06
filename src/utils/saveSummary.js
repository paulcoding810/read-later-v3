const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`

export function summariseSave({ saved = 0, duplicates = 0, skipped = 0, closed = 0 }) {
  const notes = []
  if (closed) notes.push(`Closed ${plural(closed, 'tab')}`)
  if (saved && duplicates) notes.push(`${duplicates} already saved`)
  if (skipped) {
    notes.push(
      `${plural(skipped, 'tab')} can't be saved — only web pages can${closed ? ', so left open' : ''}`,
    )
  }
  const description = notes.join(' · ') || undefined

  if (saved) return { kind: 'success', message: `Saved ${plural(saved, 'tab')}`, description }
  if (duplicates) {
    return {
      kind: 'info',
      message: duplicates === 1 ? 'Already saved' : 'All already saved',
      description,
    }
  }
  if (skipped) {
    return {
      kind: 'error',
      message: skipped === 1 ? "This page can't be saved" : "These tabs can't be saved",
      description: 'Only web pages (http and https) can be saved',
    }
  }
  return { kind: 'info', message: 'Nothing to save' }
}
