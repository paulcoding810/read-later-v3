import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { platform } from 'node:os'

const clientId = process.env.CHROME_CLIENT_ID ?? process.argv[2]
const clientSecret = process.env.CHROME_CLIENT_SECRET ?? process.argv[3]

if (!clientId || !clientSecret) {
  console.error(`Gets a Chrome Web Store refresh token for a Desktop-app OAuth client.

  CHROME_CLIENT_ID=… CHROME_CLIENT_SECRET=… node scripts/chrome-refresh-token.mjs

Create the client in Google Cloud → Credentials → OAuth client ID → Desktop app.`)
  process.exit(2)
}

const verifier = randomBytes(32).toString('base64url')
const challenge = createHash('sha256').update(verifier).digest('base64url')
const state = randomBytes(16).toString('hex')

const server = createServer()
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const redirectUri = `http://127.0.0.1:${server.address().port}`

const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
authUrl.search = new URLSearchParams({
  client_id: clientId,
  redirect_uri: redirectUri,
  response_type: 'code',
  scope: 'https://www.googleapis.com/auth/chromewebstore',
  access_type: 'offline',
  prompt: 'consent',
  code_challenge: challenge,
  code_challenge_method: 'S256',
  state,
})

const code = await new Promise((resolve, reject) => {
  server.on('request', (req, res) => {
    const params = new URL(req.url, redirectUri).searchParams
    if (!params.has('code') && !params.has('error')) {
      res.writeHead(404).end()
      return
    }
    const ok = params.get('state') === state && params.has('code')
    res.writeHead(ok ? 200 : 400, { 'content-type': 'text/plain; charset=utf-8' })
    res.end(
      ok ? 'Done — you can close this tab.' : `Failed: ${params.get('error') ?? 'state mismatch'}`,
    )
    server.close()
    ok ? resolve(params.get('code')) : reject(new Error(params.get('error') ?? 'state mismatch'))
  })

  console.error(`Opening your browser to sign in. If it does not open, visit:\n\n${authUrl}\n`)
  const opener = { darwin: 'open', win32: 'explorer' }[platform()] ?? 'xdg-open'
  spawn(opener, [authUrl.toString()], { stdio: 'ignore', detached: true })
    .on('error', () => {})
    .unref()
})

const response = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code,
    code_verifier: verifier,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
  }),
})
const tokens = await response.json()

if (!response.ok || !tokens.refresh_token) {
  console.error('Token exchange failed:', tokens.error_description ?? tokens.error ?? tokens)
  process.exit(1)
}

console.error('Refresh token (save it as the CHROME_REFRESH_TOKEN secret):\n')
console.log(tokens.refresh_token)
