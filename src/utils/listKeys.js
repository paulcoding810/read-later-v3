export function moveActive(index, key, length) {
  if (key === 'ArrowDown') return Math.min(index + 1, length - 1)
  if (key === 'ArrowUp') return Math.max(index - 1, -1)
  return index
}

export function rowToOpen(index, length, hasQuery) {
  if (length === 0) return -1
  if (index >= 0) return Math.min(index, length - 1)
  return hasQuery ? 0 : -1
}
