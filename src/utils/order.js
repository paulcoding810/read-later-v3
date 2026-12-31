export function byOldest(tabs) {
  return tabs.toSorted((a, b) => (a.date ?? 0) - (b.date ?? 0) || a.id - b.id)
}
