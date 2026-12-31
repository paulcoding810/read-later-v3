import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, platform, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'

const { values: args } = parseArgs({
  options: {
    browser: { type: 'string', default: 'chrome' },
    rows: { type: 'string', default: '40' },
    dark: { type: 'boolean', default: false },
    scroll: { type: 'string', default: '0' },
    ext: { type: 'string' },
    out: { type: 'string', default: 'qa/popup' },
    name: { type: 'string' },
    headed: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
})

if (args.help) {
  console.log(`Opens the real Read Later popup, measures it and saves a screenshot.

  --browser B   chrome (default) or firefox
  --rows N      saved tabs to seed (default 40)
  --dark        open in dark mode
  --scroll PX   scroll the list this far before measuring (default 0)
  --ext DIR     unpacked extension (default build/chrome or build/firefox)
  --out DIR     where the screenshot goes (default qa/popup)
  --name NAME   screenshot file name (default the browser name)
  --headed      show the Chrome window instead of running headless (Firefox always shows it)

Chrome comes from CHROME_PATH, or the newest Playwright download in ~/Library/Caches/ms-playwright
or ~/.cache/ms-playwright. Branded Chrome ignores --load-extension, so it cannot be used.
Firefox comes from FIREFOX_PATH, or Firefox Developer Edition / Nightly.
Exits 1 when content is wider than the space beside the scrollbar, 2 when the probe cannot run.`)
  process.exit(0)
}

if (!['chrome', 'firefox'].includes(args.browser)) {
  console.error(`Unknown browser "${args.browser}"; use chrome or firefox`)
  process.exit(2)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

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

function findFirefox() {
  if (process.env.FIREFOX_PATH) return process.env.FIREFOX_PATH
  const candidates =
    {
      darwin: [
        '/Applications/Firefox Developer Edition.app/Contents/MacOS/firefox',
        '/Applications/Firefox Nightly.app/Contents/MacOS/firefox',
      ],
      linux: ['/usr/bin/firefox-developer-edition', '/usr/bin/firefox-nightly'],
    }[platform()] ?? []
  const bin = candidates.find(existsSync)
  if (bin) return bin
  throw new Error('No Firefox Developer Edition or Nightly found. Set FIREFOX_PATH.')
}

function launch(bin, argv, env, pattern) {
  const child = spawn(bin, argv, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...env },
  })
  const url = new Promise((resolve, reject) => {
    let buffer = ''
    const read = (chunk) => {
      buffer += chunk
      const match = buffer.match(pattern)
      if (match) resolve(match[1])
    }
    child.stdout.on('data', read)
    child.stderr.on('data', read)
    child.on('exit', (code) => reject(new Error(`Browser exited early with code ${code}`)))
    setTimeout(() => reject(new Error('Browser did not open a debugging port within 30s')), 30000)
  })
  return { child, url }
}

async function connect(url, isReply, toError) {
  const ws = new WebSocket(url)
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve)
    ws.addEventListener('error', () => reject(new Error(`Could not connect to ${url}`)))
  })
  let nextId = 1
  const pending = new Map()
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data)
    if (!isReply(message)) return
    pending.get(message.id)?.(message)
    pending.delete(message.id)
  })
  const send = (method, params = {}, extra = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++
      pending.set(id, (m) => {
        const error = toError(m)
        error ? reject(new Error(`${method}: ${error}`)) : resolve(m.result)
      })
      ws.send(JSON.stringify({ id, method, params, ...extra }))
    })
  return { ws, send }
}

async function chromeDriver(ext) {
  const profile = mkdtempSync(join(tmpdir(), 'read-later-probe-'))
  const { child, url } = launch(
    findChrome(),
    [
      `--user-data-dir=${profile}`,
      '--remote-debugging-port=0',
      '--no-first-run',
      '--no-default-browser-check',
      `--disable-extensions-except=${ext}`,
      `--load-extension=${ext}`,
      ...(args.headed ? [] : ['--headless=new']),
      'about:blank',
    ],
    {},
    /DevTools listening on (ws:\S+)/,
  )
  const close = async () => {
    child.kill()
    await new Promise((r) => (child.exitCode === null ? child.once('exit', r) : r()))
    rmSync(profile, { recursive: true, force: true })
  }

  try {
    const { ws, send } = await connect(
      await url,
      (m) => m.id !== undefined,
      (m) => m.error?.message,
    )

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
        { sessionId },
      )
      if (result.exceptionDetails)
        throw new Error(result.exceptionDetails.exception?.description ?? 'evaluate failed')
      return result.result.value
    }

    const worker = await findTarget(
      (t) => t.type === 'service_worker' && t.url.endsWith('/service-worker-loader.js'),
      'the extension service worker',
    )
    const workerSession = await attach(worker.targetId)
    const { targetId: pageId } = await send('Target.createTarget', {
      url: `chrome-extension://${new URL(worker.url).host}/backup.html`,
    })
    await sleep(1500)
    const pageSession = await attach(pageId)
    let popupSession

    return {
      inPage: (expression) => evaluate(pageSession, expression),
      async openPopup() {
        let opened
        for (let attempt = 0; attempt < 3 && opened !== 'ok'; attempt++) {
          if (args.headed && platform() === 'darwin') {
            spawn('osascript', [
              '-e',
              `tell application "System Events" to set frontmost of (first process whose unix id is ${child.pid}) to true`,
            ])
          }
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
        popupSession = await attach(popup.targetId)
        await sleep(1500)
      },
      inPopup: (fn) => evaluate(popupSession, `(${fn})(window)`),
      async screenshot() {
        return (
          await send('Page.captureScreenshot', { format: 'png' }, { sessionId: popupSession })
        ).data
      },
      async close() {
        ws.close()
        await close()
      },
    }
  } catch (error) {
    await close()
    throw error
  }
}

async function firefoxDriver(ext) {
  const uuid = crypto.randomUUID()
  const profile = mkdtempSync(join(tmpdir(), 'read-later-probe-'))
  const prefs = {
    'extensions.openPopupWithoutUserGesture.enabled': true,
    'extensions.webextensions.uuids': JSON.stringify({ 'read-later@paulcoding.com': uuid }),
    'browser.shell.checkDefaultBrowser': false,
    'browser.aboutwelcome.enabled': false,
    'browser.startup.homepage_override.mstone': 'ignore',
    'datareporting.policy.dataSubmissionEnabled': false,
  }
  writeFileSync(
    join(profile, 'user.js'),
    Object.entries(prefs)
      .map(([key, value]) => `user_pref(${JSON.stringify(key)}, ${JSON.stringify(value)});`)
      .join('\n'),
  )
  const { child, url } = launch(
    findFirefox(),
    ['--profile', profile, '--no-remote', '--remote-debugging-port', '0', 'about:blank'],
    { MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' },
    /WebDriver BiDi listening on (ws:\S+)/,
  )
  const close = async () => {
    child.kill()
    await new Promise((r) => (child.exitCode === null ? child.once('exit', r) : r()))
    rmSync(profile, { recursive: true, force: true })
  }

  try {
    const { ws, send } = await connect(
      `${await url}/session`,
      (m) => m.type === 'success' || m.type === 'error',
      (m) => m.type === 'error' && `${m.error}: ${m.message}`,
    )
    const evaluate = async (context, expression) => {
      const result = await send('script.evaluate', {
        expression,
        target: { context },
        awaitPromise: true,
      })
      if (result.type === 'exception') throw new Error(result.exceptionDetails.text)
      return result.result.value
    }

    await send('session.new', { capabilities: {} })
    await send('webExtension.install', { extensionData: { type: 'path', path: ext } })

    const chromeWindow = (await send('browsingContext.getTree', { 'moz:scope': 'chrome' }))
      .contexts[0].context
    await evaluate(
      chromeWindow,
      `(() => {
        gBrowser.selectedTab = gBrowser.addTab('moz-extension://${uuid}/backup.html', {
          triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal(),
        })
      })()`,
    )

    let page
    for (let i = 0; i < 50 && !page; i++) {
      const { contexts } = await send('browsingContext.getTree', {})
      page = contexts.find((c) => c.url.startsWith(`moz-extension://${uuid}/`))?.context
      if (!page) await sleep(200)
    }
    if (!page) throw new Error('Timed out waiting for the extension page')
    await sleep(1000)

    const popupWindow = `browser.extension.getViews({ type: 'popup' })[0]`

    return {
      inPage: (expression) => evaluate(page, expression),
      async openPopup() {
        const opened = await evaluate(
          page,
          `browser.action.openPopup().then(() => 'ok', (e) => e.message)`,
        )
        if (opened !== 'ok') throw new Error(`Could not open the popup: ${opened}`)
        let ready = false
        for (let i = 0; i < 50 && !ready; i++) {
          ready = await evaluate(
            page,
            `Boolean(${popupWindow}?.document.querySelector('[title=Groups]'))`,
          )
          if (!ready) await sleep(200)
        }
        if (!ready) throw new Error('The popup did not open within 10s; run the probe again')
        await sleep(1000)
      },
      inPopup: (fn) => evaluate(page, `(${fn})(${popupWindow})`),
      async screenshot() {
        const dataUrl = await evaluate(
          chromeWindow,
          `(async () => {
            const frame = document.querySelector('.webextension-popup-browser')
            const bitmap = await frame.browsingContext.currentWindowGlobal.drawSnapshot(
              null, window.devicePixelRatio, 'white')
            const canvas = document.createElementNS('http://www.w3.org/1999/xhtml', 'canvas')
            canvas.width = bitmap.width
            canvas.height = bitmap.height
            canvas.getContext('2d').drawImage(bitmap, 0, 0)
            return canvas.toDataURL('image/png')
          })()`,
        )
        return dataUrl.split(',')[1]
      },
      async close() {
        ws.close()
        await close()
      },
    }
  } catch (error) {
    await close()
    throw error
  }
}

const measure = `async (win) => {
  const doc = win.document
  const scroller = doc.getElementById('app')
  scroller.scrollTop = ${Number(args.scroll)}
  await new Promise((r) => win.setTimeout(r, 200))
  const right = (el) => el && Math.round(el.getBoundingClientRect().right)
  const row = doc.querySelector('[data-row]')
  return JSON.stringify({
    window: { width: win.innerWidth, height: win.innerHeight },
    page: {
      scrollWidth: doc.documentElement.scrollWidth,
      scrollbar: win.innerWidth - doc.documentElement.clientWidth,
    },
    list: {
      width: scroller.offsetWidth,
      contentWidth: scroller.clientWidth,
      height: scroller.clientHeight,
      scrollHeight: scroller.scrollHeight,
      scrollTop: scroller.scrollTop,
    },
    rightEdges: {
      groupsButton: right(doc.querySelector('[title=Groups]')),
      row: right(row),
      rowButtons: right(row?.querySelector('[data-row-actions]')),
    },
    headerTop: Math.round(doc.querySelector('[title=Groups]').getBoundingClientRect().top),
  })
}`

const ext = resolve(args.ext ?? `build/${args.browser}`)
const name = args.name ?? args.browser
let exitCode = 0
let driver

try {
  if (!existsSync(join(ext, 'manifest.json'))) {
    throw new Error(
      `${ext} has no manifest.json. Run \`pnpm build${args.browser === 'firefox' ? ':firefox' : ''}\` first.`,
    )
  }

  driver = await (args.browser === 'firefox' ? firefoxDriver(ext) : chromeDriver(ext))

  const rows = Array.from({ length: Number(args.rows) }, (_, i) => ({
    url: `https://example${i}.com/some/long/path/to/an/article-${i}`,
    title: `A fairly long saved article title number ${i} that should truncate`,
    date: Date.now() - i * 3600e3,
    ...(i % 3 === 0 ? { tags: ['rust', 'later'] } : {}),
  }))
  const seeded = await driver.inPage(
    `(globalThis.browser ?? chrome).storage.local.set({ darkMode: ${args.dark} })
      .then(() => (globalThis.browser ?? chrome).runtime.sendMessage({ type: 'import_data', data: { read_later: ${JSON.stringify(rows)} } }))
      .then((response) => JSON.stringify(response))`,
  )
  if (!JSON.parse(seeded)?.success) throw new Error(`Seeding failed: ${seeded}`)

  await driver.openPopup()
  const metrics = JSON.parse(await driver.inPopup(measure))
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

  mkdirSync(args.out, { recursive: true })
  const file = resolve(args.out, `${name}.png`)
  writeFileSync(file, Buffer.from(await driver.screenshot(), 'base64'))
  console.log(`Screenshot: ${file}`)
} catch (error) {
  console.error(error.message)
  exitCode = 2
} finally {
  await driver?.close()
}
process.exit(exitCode)
