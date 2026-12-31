export function displayUrl(url, { withPath = false } = {}) {
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    return url
  }
  const host = parsed.hostname.replace(/^www\./, '')
  if (!withPath) return host
  const rest = `${parsed.pathname === '/' ? '' : parsed.pathname}${parsed.search}`
  try {
    return host + decodeURI(rest)
  } catch {
    return host + rest
  }
}
