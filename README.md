[![Badge Commits]][Commit Rate]
[![Badge Issues]][Issues]
[![Badge License]][License]
[![Badge Mozilla]][Mozilla]
[![Badge Chrome]][Chrome]

---

<h1 align="center">
<sub>
<img src="public/img/logo-48.png" height="38" width="38">
</sub>
Read Later
</h1>

---

<p align="center">
<a href="https://addons.mozilla.org/addon/read-it-later/"><img src="https://user-images.githubusercontent.com/585534/107280546-7b9b2a00-6a26-11eb-8f9f-f95932f4bfec.png" alt="Get Read Later for Firefox"></a>
<a href="https://chromewebstore.google.com/detail/read-later/cbkpffbpdnkdlfdaoeakdelhmakefomb"><img src="https://user-images.githubusercontent.com/585534/107280622-91a8ea80-6a26-11eb-8d07-77c548b28665.png" alt="Get Read Later for Chromium"></a>
</p>

Read Later is a lightweight tab-saving extension for people who want to keep useful pages without leaving dozens of tabs open.

---

## ℹ️ About

This is an improved version of the original Read Later extension, featuring:

- Lighter footprint
- Enhanced user interface
- Manifest V3 support

Older versions:

- [ver 1](https://github.com/paulcoding810/MyExtensions/tree/main/ReadLater)
- [ver 2](https://github.com/paulcoding810/LExtension)
- [ver 3](https://github.com/paulcoding810/read-later-v2)

## 🚀 Features

### Tab Management

- Quick save current tab with `Ctrl + B`
- Quick open ReadLater popup with `Ctrl + Shift + B`
- Open tab in incognito mode with `Shift + Click`
- Open saved tabs in new window. `Cmd/Ctrl + Click` to also remove tab from reading list
- Fuzzy search through saved tabs, by title, URL or tag
- Tag saved tabs and filter the list by tag
- Export all saved tabs to JSON
- Copy all URLs from selected tabs
- Favicon caching with ability to invalidate cache (Chrome)

### Group Organization

- Create and manage collections of related tabs
- Click a group to open all its URLs at once

## 🛠️ Installation

Prerequisites:

- Node.js 22
- pnpm 9

Setup:

```bash
# Install dependencies
pnpm i
```

### 💻 Development (Chrome)

```bash
# Start development server
pnpm dev
```

### 🏗️ Building

```bash
pnpm build # for Chrome extension
pnpm build:firefox # for Firefox add-on
```

### 🔍 Checking the popup layout

```bash
pnpm probe                 # Chrome, 40 rows, light mode
pnpm probe:firefox         # Firefox Developer Edition
pnpm probe --dark --rows 3 --scroll 1200
```

Builds, opens the real popup with seeded rows, prints its measurements, saves a screenshot to
`qa/popup/` and exits 1 if anything is wider than the space beside the scrollbar.

- Chrome needs Playwright's Chromium (`npx playwright install chromium`) or `CHROME_PATH`, because
  branded Chrome no longer loads unpacked extensions from the command line. On macOS it briefly
  brings that browser to the front, since Chrome only opens a popup in a focused window.
- Firefox needs Developer Edition or Nightly, or `FIREFOX_PATH`. It runs in a throwaway profile
  that allows opening the popup without a click and gives the probe system access, so it can open
  the extension's pages and capture the popup.

### 📦 Packing

To create a zip file for distribution, run:

```bash
pnpm zip # for chrome
pnpm zip:firefox # for firefox
```

### Reproducing a release build

Release builds are bundled and minified. To rebuild one from source, for example for an add-on
store review, check out the release tag and run:

```bash
pnpm install --frozen-lockfile
pnpm build           # Chrome, output in build/chrome
pnpm build:firefox   # Firefox, output in build/firefox
```

This matches what the release workflow runs, on Node.js 22 and pnpm 9.

### Loading in Chrome

1. Enable Developer mode
2. Click "Load unpacked"
3. Select the `build/chrome` folder

### Firefox Extension Developer Mode

1. Build your project firstly by running `pnpm build:firefox`
2. Open Firefox and go to `about:debugging#/runtime/this-firefox`
3. Click on 'Load Temporary Add-on"
4. Select `manifest.json` in the `build/firefox` folder

---

Built with [gen-ext](https://github.com/paulcoding810/gen-ext)

<!----------------------------------[ Badges ]--------------------------------->

[Mozilla]: https://addons.mozilla.org/addon/read-it-later/
[Chrome]: https://chromewebstore.google.com/detail/read-later/cbkpffbpdnkdlfdaoeakdelhmakefomb
[License]: LICENSE.txt
[Commit Rate]: https://github.com/paulcoding810/read-later-v3/commits/main
[Issues]: https://github.com/paulcoding810/read-later-v3/issues
[Badge Commits]: https://img.shields.io/github/commit-activity/m/paulcoding810/read-later-v3?label=Commits
[Badge Mozilla]: https://img.shields.io/amo/v/read-it-later
[Badge Chrome]: https://img.shields.io/chrome-web-store/v/cbkpffbpdnkdlfdaoeakdelhmakefomb
[Badge License]: https://img.shields.io/badge/License-MIT-blue.svg
[Badge Issues]: https://img.shields.io/github/issues/paulcoding810/read-later-v3/issues
