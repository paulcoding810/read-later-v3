import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, platform, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const headed = process.argv.includes('--headed')
const [extArg, outArg] = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))
const ext = resolve(extArg ?? 'build/chrome')
const out = resolve(outArg ?? 'qa/store/raw')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  const root = join(homedir(), 'Library/Caches/ms-playwright')
  const versions = readdirSync(root)
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]))
  for (const v of versions) {
    for (const rel of [
      'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
      'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
    ]) {
      const bin = join(root, v, rel)
      if (existsSync(bin)) return bin
    }
  }
  throw new Error('No Chrome for Testing found')
}

const day = 864e5
const now = Date.now()
const rows = [
  [
    'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout',
    'CSS grid layout - CSS | MDN',
    ['css', 'frontend'],
  ],
  [
    'https://en.wikipedia.org/wiki/Pomodoro_Technique',
    'Pomodoro Technique - Wikipedia',
    ['productivity'],
  ],
  ['https://web.dev/articles/vitals', 'Web Vitals | Articles | web.dev', ['performance']],
  [
    'https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3',
    'Extensions / Manifest V3 | Chrome for Developers',
    ['extensions'],
  ],
  ['https://en.wikipedia.org/wiki/Sourdough', 'Sourdough - Wikipedia', ['cooking']],
  [
    'https://developer.mozilla.org/en-US/docs/Web/CSS/Using_CSS_custom_properties',
    'Using CSS custom properties (variables) - CSS | MDN',
    ['css'],
  ],
  ['https://www.rust-lang.org/learn', 'Learn Rust - Rust Programming Language', ['rust']],
  [
    'https://en.wikipedia.org/wiki/Spaced_repetition',
    'Spaced repetition - Wikipedia',
    ['productivity'],
  ],
  ['https://react.dev/learn/thinking-in-react', 'Thinking in React – React', ['frontend']],
  [
    'https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API',
    'IndexedDB API - Web APIs | MDN',
    [],
  ],
  ['https://en.wikipedia.org/wiki/Iceland', 'Iceland - Wikipedia', ['travel']],
  ['https://web.dev/learn/css', 'Learn CSS | web.dev', ['css']],
  [
    'https://nodejs.org/en/learn/getting-started/introduction-to-nodejs',
    'Introduction to Node.js',
    [],
  ],
  ['https://en.wikipedia.org/wiki/Typography', 'Typography - Wikipedia', ['design']],
  ['https://vitejs.dev/guide/', 'Getting Started | Vite', ['frontend']],
  ['https://en.wikipedia.org/wiki/Espresso', 'Espresso - Wikipedia', ['cooking']],
].map(([url, title, tags], i) => ({
  url,
  title,
  date: now - [0.02, 0.1, 0.4, 1, 1.3, 2, 3, 4, 6, 8, 11, 15, 20, 26, 33, 40][i] * day,
  ...(tags.length ? { tags } : {}),
}))
const groups = [
  { name: 'Weekend reading', urls: [rows[1].url, rows[4].url, rows[10].url, rows[15].url] },
  {
    name: 'Frontend research',
    urls: [rows[0].url, rows[5].url, rows[8].url, rows[11].url, rows[14].url],
  },
  { name: 'Learning', urls: [rows[6].url, rows[7].url, rows[12].url] },
]

mkdirSync(out, { recursive: true })
const profile = mkdtempSync(join(tmpdir(), 'read-later-store-'))
const child = spawn(
  findChrome(),
  [
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
    `--disable-extensions-except=${ext}`,
    `--load-extension=${ext}`,
    '--window-size=1400,1000',
    ...(headed ? [] : ['--headless=new', '--force-device-scale-factor=2']),
    'about:blank',
  ],
  { stdio: ['ignore', 'pipe', 'pipe'] },
)
const wsUrl = await new Promise((res, rej) => {
  let buf = ''
  const read = (c) => {
    buf += c
    const m = buf.match(/DevTools listening on (ws:\S+)/)
    if (m) res(m[1])
  }
  child.stdout.on('data', read)
  child.stderr.on('data', read)
  setTimeout(() => rej(new Error('no devtools port')), 30000)
})

const ws = new WebSocket(wsUrl)
await new Promise((r) => ws.addEventListener('open', r))
let nextId = 1
const pending = new Map()
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data)
  if (m.id !== undefined) pending.get(m.id)?.(m)
})
const send = (method, params = {}, sessionId) =>
  Promise.race([
    new Promise((res, rej) => {
      const id = nextId++
      pending.set(id, (m) =>
        m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result),
      )
      ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
    }),
    sleep(30000).then(() => {
      throw new Error(`${method}: timed out`)
    }),
  ])
const findTarget = async (pred, what) => {
  for (let i = 0; i < 50; i++) {
    const t = (await send('Target.getTargets')).targetInfos.find(pred)
    if (t) return t
    await sleep(200)
  }
  throw new Error(`no ${what}`)
}
const attach = async (targetId) =>
  (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId
const evaluate = async (session, expression) => {
  const r = await send(
    'Runtime.evaluate',
    { expression, awaitPromise: true, returnByValue: true },
    session,
  )
  if (r.exceptionDetails)
    throw new Error(r.exceptionDetails.exception?.description ?? 'eval failed')
  return r.result.value
}
const shot = async (session, name, clip) => {
  const { data } = await send(
    'Page.captureScreenshot',
    { format: 'png', ...(clip && { clip }) },
    session,
  )
  writeFileSync(join(out, `${name}.png`), Buffer.from(data, 'base64'))
  console.log(`saved ${name}.png`)
}

try {
  const worker = await findTarget(
    (t) => t.type === 'service_worker' && t.url.endsWith('/service-worker-loader.js'),
    'service worker',
  )
  const host = new URL(worker.url).host
  const workerSession = await attach(worker.targetId)
  const { targetId: pageId } = await send('Target.createTarget', {
    url: `chrome-extension://${host}/backup.html`,
  })
  await sleep(1500)
  const page = await attach(pageId)
  const seeded = await evaluate(
    page,
    `chrome.runtime.sendMessage({ type: 'import_data', data: ${JSON.stringify({ read_later: [...rows].reverse(), groups })} }).then(JSON.stringify)`,
  )
  console.log('seeded', seeded)

  const setDark = (dark) => evaluate(page, `chrome.storage.local.set({ darkMode: ${dark} })`)

  const openPopup = async () => {
    if (!headed) {
      const { targetId } = await send('Target.createTarget', {
        url: `chrome-extension://${host}/popup.html`,
      })
      const s = await attach(targetId)
      await send(
        'Emulation.setDeviceMetricsOverride',
        { width: 320, height: 600, deviceScaleFactor: 2, mobile: false },
        s,
      )
      await send('Page.reload', {}, s)
      await sleep(2500)
      return { session: s, targetId }
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      if (platform() === 'darwin') {
        spawn('osascript', [
          '-e',
          `tell application "System Events" to set frontmost of (first process whose unix id is ${child.pid}) to true`,
        ])
      }
      await sleep(1000)
      const r = await evaluate(
        workerSession,
        `chrome.windows.getAll().then(async ([w]) => { await chrome.windows.update(w.id, { focused: true }); return chrome.action.openPopup({ windowId: w.id }).then(() => 'ok', (e) => e.message) })`,
      )
      if (r === 'ok') break
    }
    const popup = await findTarget((t) => t.url.endsWith('/popup.html'), 'popup')
    const s = await attach(popup.targetId)
    await sleep(2500)
    return { session: s, targetId: popup.targetId }
  }
  const closePopup = async ({ targetId }) => {
    await send('Target.closeTarget', { targetId }).catch(() => {})
    await sleep(500)
  }
  const popupShot = async (session, name) => {
    const height = headed
      ? undefined
      : await evaluate(
          session,
          `Math.ceil(document.querySelector('#app').getBoundingClientRect().height)`,
        )
    await shot(session, name, height && { x: 0, y: 0, width: 320, height, scale: 1 })
  }
  const search = (session, query) =>
    evaluate(
      session,
      `(() => { const i = document.querySelector('input[placeholder="Search..."]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; i.focus(); set.call(i, ${JSON.stringify(query)}); i.dispatchEvent(new Event('input', { bubbles: true })); })()`,
    )

  await setDark(false)
  let p = await openPopup()
  await popupShot(p.session, 'popup-light')
  await search(p.session, 'wikipedia')
  await sleep(1200)
  await popupShot(p.session, 'popup-search')
  await closePopup(p)

  await setDark(true)
  p = await openPopup()
  await popupShot(p.session, 'popup-dark')
  await closePopup(p)
  await setDark(false)

  for (const [file, name] of [
    ['groups.html', 'groups'],
    ['usage.html', 'usage'],
  ]) {
    const { targetId } = await send('Target.createTarget', {
      url: `chrome-extension://${host}/${file}`,
    })
    const s = await attach(targetId)
    await send(
      'Emulation.setDeviceMetricsOverride',
      { width: 880, height: 560, deviceScaleFactor: 2, mobile: false },
      s,
    )
    await send('Emulation.setScrollbarsHidden', { hidden: true }, s)
    await sleep(2500)
    await shot(s, name)
  }
} finally {
  ws.close()
  child.kill()
  await new Promise((r) => (child.exitCode === null ? child.once('exit', r) : r()))
  rmSync(profile, { recursive: true, force: true })
}
