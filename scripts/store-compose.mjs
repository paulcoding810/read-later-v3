import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const raw = resolve(process.argv[2] ?? 'qa/store/raw')
const out = resolve(process.argv[3] ?? 'qa/store')
const work = join(out, '.html')
mkdirSync(work, { recursive: true })

const root = join(homedir(), 'Library/Caches/ms-playwright')
const chrome =
  process.env.CHROME_PATH ??
  readdirSync(root)
    .filter((d) => /^chromium-\d+$/.test(d))
    .sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]))
    .flatMap((v) =>
      ['chrome-mac-arm64', 'chrome-mac-x64'].map((dir) =>
        join(
          root,
          v,
          dir,
          'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing',
        ),
      ),
    )
    .find(existsSync)
if (!chrome)
  throw new Error(
    'No Chrome for Testing found. Set CHROME_PATH or run `npx playwright install chromium`.',
  )

const img = (name) => `file://${join(raw, `${name}.png`)}`

const base = `
  * { margin: 0; box-sizing: border-box; }
  html, body { width: 1280px; height: 800px; overflow: hidden; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Inter, sans-serif;
    background: radial-gradient(circle at 15% 20%, #5b9dff 0%, #2b7fff 45%, #1c5fd6 100%);
    color: white;
    display: flex; align-items: center;
  }
  body.dark { background: radial-gradient(circle at 15% 20%, #334155 0%, #1e293b 50%, #0f172a 100%); }
  h1 { font-size: 56px; line-height: 1.1; font-weight: 750; letter-spacing: -0.02em; }
  p { font-size: 24px; line-height: 1.45; margin-top: 24px; opacity: 0.92; }
  kbd { font: inherit; font-size: 20px; padding: 2px 10px; border-radius: 8px; background: rgba(255,255,255,0.18); border: 1px solid rgba(255,255,255,0.35); }
  .popup { border-radius: 14px; overflow: hidden; box-shadow: 0 30px 70px rgba(0,0,0,0.35), 0 0 0 1px rgba(0,0,0,0.08); background: white; }
  .popup img { display: block; width: 320px; }
  .window { border-radius: 12px; overflow: hidden; box-shadow: 0 30px 70px rgba(0,0,0,0.35); background: white; }
  .bar { height: 34px; background: #e5e7eb; display: flex; align-items: center; gap: 8px; padding: 0 14px; }
  .bar i { width: 12px; height: 12px; border-radius: 50%; background: #f87171; }
  .bar i:nth-child(2) { background: #fbbf24; } .bar i:nth-child(3) { background: #34d399; }
  .crop { overflow: hidden; }
  .crop img { display: block; }
`

const side = ({ title, text, shot, dark, height }) => `
  <body class="${dark ? 'dark' : ''}" style="padding: 0 110px; gap: 90px; justify-content: space-between">
    <div style="flex: 1; max-width: 580px"><h1>${title}</h1><p>${text}</p></div>
    <div class="popup" style="${height ? `height:${height}px` : ''}"><img src="${img(shot)}"></div>
  </body>`

const wide = ({ title, text, shot, cropHeight }) => `
  <body style="flex-direction: column; justify-content: flex-start; padding-top: 56px">
    <div style="text-align: center; max-width: 1000px"><h1 style="font-size: 46px">${title}</h1><p style="margin-top: 14px">${text}</p></div>
    <div class="window" style="margin-top: 40px; width: 1060px">
      <div class="bar"><i></i><i></i><i></i></div>
      <div class="crop" style="height: ${cropHeight}px"><img src="${img(shot)}" style="width: 1060px"></div>
    </div>
  </body>`

const frames = [
  [
    '1-save',
    side({
      title: 'Save tabs now.<br>Read them later.',
      text: 'Press <kbd>Ctrl</kbd> + <kbd>B</kbd> or click the toolbar icon to save every highlighted tab. Your list stays in your browser.',
      shot: 'popup-light',
      height: 600,
    }),
  ],
  [
    '2-search',
    side({
      title: 'Find any saved page in seconds',
      text: 'Search titles, addresses and tags as you type. Typos are fine.',
      shot: 'popup-search',
    }),
  ],
  [
    '3-dark',
    side({
      title: 'Easy on the eyes',
      text: 'Switch to the dark theme from the menu.',
      shot: 'popup-dark',
      dark: true,
      height: 600,
    }),
  ],
  [
    '4-groups',
    wide({
      title: 'Keep related pages together',
      text: 'Put saved pages into groups and open a whole group in one click.',
      shot: 'groups',
      cropHeight: 420,
    }),
  ],
  [
    '5-shortcuts',
    wide({
      title: 'Made for the keyboard',
      text: 'Save, open and tidy up your list without reaching for the mouse.',
      shot: 'usage',
      cropHeight: 450,
    }),
  ],
]

for (const [name, body] of frames) {
  const html = join(work, `${name}.html`)
  writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>${base}</style>${body}`)
  const png = join(out, `${name}.png`)
  execFileSync(
    chrome,
    [
      '--headless',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--window-size=1280,800',
      '--allow-file-access-from-files',
      '--virtual-time-budget=3000',
      `--screenshot=${png}`,
      `file://${html}`,
    ],
    { stdio: 'ignore' },
  )
  console.log(png)
}
