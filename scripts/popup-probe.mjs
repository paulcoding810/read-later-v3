import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, platform, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const { values: args } = parseArgs({
  options: {
    rows: { type: 'string', default: '40' },
    dark: { type: 'boolean', default: false },
    scroll: { type: 'string', default: '0' },
    ext: { type: 'string', default: 'build/chrome' },
    out: { type: 'string', default: 'qa/popup' },
    name: { type: 'string', default: 'popup' },
    help: { type: 'boolean', short: 'h', default: false },
  },
})

if (args.help) {
  console.log(`Opens the real Read Later popup in Chrome for Testing, measures it and saves a screenshot.

  --rows N      saved tabs to seed (default 40)
  --dark        open in dark mode
  --scroll PX   scroll the list this far before measuring (default 0)
  --ext DIR     unpacked extension (default build/chrome)
  --out DIR     where the screenshot goes (default qa/popup)
  --name NAME   screenshot file name (default popup)

Chrome comes from CHROME_PATH, or the newest Playwright download in ~/Library/Caches/ms-playwright
or ~/.cache/ms-playwright. Branded Chrome ignores --load-extension, so it cannot be used.
Exits 1 when content is wider than the space beside the scrollbar.`)
  process.exit(0)
}

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  const roots = [
    join(homedir(), 'Library/Caches/ms-playwright'),
    join(homedir(), '.cache/ms-playwright'),
  ]
  const app =
    {
      darwin: [
        'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        'chrome-mac/Chromium.app/Contents/MacOS/Chromium',
      ],
      linux: ['chrome-linux64/chrome', 'chrome-linux/chrome'],
    }[platform()] ?? []

  for (const root of roots.filter(existsSync)) {
    const versions = readdirSync(root)
      .filter((dir) => /^chromium-\d+$/.test(dir))
      .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]))
    for (const version of versions) {
      const bin = app.map((rel) => join(root, version, rel)).find(existsSync)
      if (bin) return bin
    }
  }
  throw new Error(
    'No Chrome for Testing found. Set CHROME_PATH or run `npx playwright install chromium`.',
  )
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const ext = resolve(args.ext)
if (!existsSync(join(ext, 'manifest.json'))) {
  throw new Error(`${ext} has no manifest.json. Run \`pnpm build\` first.`)
}

const profile = mkdtempSync(join(tmpdir(), 'read-later-probe-'))
const chrome = spawn(
  findChrome(),
  [
    `--user-data-dir=${profile}`,
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
    `--disable-extensions-except=${ext}`,
    `--load-extension=${ext}`,
    'about:blank',
  ],
  { stdio: ['ignore', 'ignore', 'pipe'] },
)

const wsUrl = await new Promise((resolve, reject) => {
  let buffer = ''
  chrome.stderr.on('data', (chunk) => {
    buffer += chunk
    const match = buffer.match(/DevTools listening on (ws:\S+)/)
    if (match) resolve(match[1])
  })
  chrome.on('exit', (code) => reject(new Error(`Chrome exited early with code ${code}`)))
})

const ws = new WebSocket(wsUrl)
await new Promise((r) => ws.addEventListener('open', r))

let nextId = 1
const pending = new Map()
ws.addEventListener('message', (event) => {
  const message = JSON.parse(event.data)
  pending.get(message.id)?.(message)
  pending.delete(message.id)
})

const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = nextId++
    pending.set(id, (m) =>
      m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result),
    )
    ws.send(JSON.stringify({ id, method, params, sessionId }))
  })

const findTarget = async (predicate, what) => {
  for (let i = 0; i < 50; i++) {
    const { targetInfos } = await send('Target.getTargets')
    const target = targetInfos.find(predicate)
    if (target) return target
    await sleep(200)
  }
  throw new Error(`Timed out waiting for ${what}`)
}

const attach = async (targetId) =>
  (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId

const evaluate = async (sessionId, expression) => {
  const result = await send(
    'Runtime.evaluate',
    { expression, awaitPromise: true, returnByValue: true },
    sessionId,
  )
  if (result.exceptionDetails)
    throw new Error(result.exceptionDetails.exception?.description ?? 'evaluate failed')
  return result.result.value
}

const focusChrome = () => {
  if (platform() !== 'darwin') return
  spawn('osascript', [
    '-e',
    `tell application "System Events" to set frontmost of (first process whose unix id is ${chrome.pid}) to true`,
  ])
}

const MEASURE = `(async () => {
  const scroller = document.getElementById('app')
  scroller.scrollTop = ${Number(args.scroll)}
  await new Promise((r) => setTimeout(r, 200))
  const right = (el) => el && Math.round(el.getBoundingClientRect().right)
  const row = document.querySelector('.group.relative')
  return {
    window: { width: innerWidth, height: innerHeight },
    page: { scrollWidth: document.documentElement.scrollWidth, scrollbar: innerWidth - document.documentElement.clientWidth },
    list: { width: scroller.offsetWidth, contentWidth: scroller.clientWidth, height: scroller.clientHeight, scrollHeight: scroller.scrollHeight, scrollTop: scroller.scrollTop },
    rightEdges: {
      groupsButton: right(document.querySelector('[title=Groups]')),
      row: right(row),
      rowButtons: right(row?.querySelector('.absolute')),
    },
    headerTop: Math.round(document.querySelector('[title=Groups]').getBoundingClientRect().top),
  }
})()`

let exitCode = 0
try {
  const isOurWorker = (t) =>
    t.type === 'service_worker' && t.url.endsWith('/service-worker-loader.js')
  const worker = await findTarget(isOurWorker, 'the extension service worker')
  const extensionId = new URL(worker.url).host
  const workerSession = await attach(worker.targetId)

  const { targetId: pageId } = await send('Target.createTarget', {
    url: `chrome-extension://${extensionId}/backup.html`,
  })
  await sleep(1500)
  const pageSession = await attach(pageId)

  const rows = Array.from({ length: Number(args.rows) }, (_, i) => ({
    url: `https://example${i}.com/some/long/path/to/an/article-${i}`,
    title: `A fairly long saved article title number ${i} that should truncate`,
    date: Date.now() - i * 3600e3,
    ...(i % 3 === 0 ? { tags: ['rust', 'later'] } : {}),
  }))
  await evaluate(
    pageSession,
    `Promise.all([
      chrome.storage.local.set({ darkMode: ${args.dark} }),
      new Promise((r) => chrome.runtime.sendMessage({ type: 'import_data', data: { read_later: ${JSON.stringify(rows)} } }, r)),
    ])`,
  )

  let opened
  for (let attempt = 0; attempt < 3 && opened !== 'ok'; attempt++) {
    focusChrome()
    await sleep(1000)
    opened = await evaluate(
      workerSession,
      `chrome.windows.getAll().then(async ([w]) => {
        await chrome.windows.update(w.id, { focused: true })
        return chrome.action.openPopup({ windowId: w.id }).then(() => 'ok', (e) => e.message)
      })`,
    )
  }
  if (opened !== 'ok') throw new Error(`Could not open the popup: ${opened}`)

  const popup = await findTarget(
    (t) => t.url.endsWith('/popup.html') && t.type !== 'service_worker',
    'the popup',
  )
  const popupSession = await attach(popup.targetId)
  await sleep(1500)

  const metrics = await evaluate(popupSession, MEASURE)
  console.log(JSON.stringify(metrics, null, 2))

  const limit = metrics.list.contentWidth
  const overflow = Object.entries(metrics.rightEdges).filter(([, edge]) => edge > limit)
  if (metrics.page.scrollWidth > metrics.window.width)
    overflow.push(['page', metrics.page.scrollWidth])
  if (overflow.length) {
    console.error(
      `Overlap: ${overflow.map(([k, v]) => `${k} ends at ${v}px`).join(', ')}; only ${limit}px fit beside the scrollbar`,
    )
    exitCode = 1
  } else {
    console.log(`OK: everything fits in the ${limit}px beside the scrollbar`)
  }

  const { data } = await send('Page.captureScreenshot', { format: 'png' }, popupSession)
  mkdirSync(args.out, { recursive: true })
  const file = resolve(args.out, `${args.name}.png`)
  writeFileSync(file, Buffer.from(data, 'base64'))
  console.log(`Screenshot: ${file}`)
} catch (error) {
  console.error(error.message)
  exitCode = 2
} finally {
  ws.close()
  chrome.kill()
  await new Promise((r) => chrome.once('exit', r))
  rmSync(profile, { recursive: true, force: true })
}
process.exit(exitCode)
