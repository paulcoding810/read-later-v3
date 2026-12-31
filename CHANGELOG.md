# Changelog

Notable changes to Read Later. Firefox builds carry the same changes under a `3.x` version number,
so Chrome `1.4.0` is Firefox `3.4.0`.

To release, add a section headed `## [x.y.z] - YYYY-MM-DD` and push the matching `vx.y.z` tag. The
release workflow publishes that section as the GitHub release notes, and fails if it is missing.

Entries before 1.4.0 were reconstructed from the git history.

## [1.6.0] - 2027-01-01

### Added

- A redesigned look: compact rows, a sectioned menu and matching Groups, Shortcuts and Backup pages.
- Import a Pocket export (CSV or HTML) or a bookmarks file from any browser.
- Open List in a Tab: a wider list that stays open while you work through it.
- Rename a saved tab.
- Tag suggestions from the tags you already use.
- Copy the selected rows as Markdown links.
- Save All Tabs in Window.
- Oldest First / Newest First.
- Arrow keys and Enter in the search box open entries without the mouse.
- Right-click a page to save it.

### Fixed

- The same article saved with and without tracking parameters (utm_source and the like) counted as two.

## [1.5.0] - 2026-12-06

### Added

- Undo after removing or deleting saved tabs.
- Short confirmations for tagging, adding to a group, saving and copying.
- Save & Close Selected Tabs: saves the tabs, then closes the ones now in your list.
- The popup shows when the page you are on is saved, with a Remove button.

### Fixed

- Saving from Firefox Reader View saved nothing.
- Tabs that can't be saved, like settings pages or local files, were reported as "already saved".
- Failed actions in the popup did nothing instead of saying so.
- The scrollbar covered the right edge of the popup in recent Chrome.
- The green "saved" badge turned blue moments after saving, and after deleting other tabs.

## [1.4.0] - 2026-11-28

### Added

- Select several saved tabs at once and tag, untag, add to a group or delete them together. The
  selection survives searching and tag filtering, so you can gather tabs from several views first.
- Each saved tab shows how long ago you saved it. Hover the age for the exact date and time.
- Add the tabs you have open to a group from the ⋯ menu.
- Remove a single URL from a group, rename a group, or delete one, without editing JSON.
- Open saved tabs from the keyboard: Tab to a title and press Enter. Tabbing into a row reveals
  its buttons, and every button now has a name for screen readers.
- Type `-tag` in the selection's tag box to remove that tag instead of adding it.

### Fixed

- Saving in the group JSON editor could delete other groups when a name appeared twice. Saves are
  now checked first and applied all-or-nothing.
- Importing a file that was not a backup reported success in green, and rows the import could not
  read were counted as "already saved". Such files are now refused, and the summary turns red and
  lists unreadable rows separately from duplicates.
- Excluding with `!` in search (for example `!done`) returned the wrong rows.
- After one failed start, search could show an empty list until the browser was restarted.
- The badge never turned green or orange after saving a tab.
- Holding Space or Enter on a group reopened all its tabs over and over.
- Tagging a selection near the 12-tag limit showed tags that were not saved.

### Changed

- Search waits until you pause typing, and no longer re-reads storage on every keystroke.
- Favicons are looked up once per site instead of once per row, and their memory is released.

## [1.3.0] - 2026-09-21

### Added

- Tags on saved tabs. Click a tag to show only the tabs that carry it.
- Search operators: `=` exact, `!` exclude, `|` either, `^` starts with, `$` ends with.
- A Backup & Restore page for importing an exported file.
- A Shortcuts page listing every key and click action.
- The version number in the menu links to these release notes.

### Changed

- The ⋯ menu is regrouped and relabelled.

### Fixed

- The search box was not focused when the popup opened in Firefox.

## [1.2.1] - 2026-09-12

### Changed

- Firefox shows each tab's own favicon instead of fetching one.

## [1.2.0] - 2026-06-29

### Added

- Dark mode.
- A sample group is shown when you have no groups yet.

### Changed

- Refreshed icons and styling.
- Clicking outside the ⋯ menu closes it.

## [1.1.6] - 2026-06-08

### Added

- On Windows Firefox, a page explains how to change the save shortcut, which clashes with the
  Bookmarks Sidebar.

### Changed

- Groups open their tabs from the background, so they keep opening after the popup closes.

## [1.1.5] - 2026-05-18

### Added

- Ctrl+Shift+B opens the popup.

### Changed

- New icons.

## [1.1.4] - 2026-05-12

### Fixed

- A favicon that failed to load could leave a row without an icon.

## [1.1.3] - 2026-05-11

### Added

- A menu action to clear cached favicons.

### Fixed

- Favicons failing to load in Firefox.

## [1.1.2] - 2026-05-11

### Changed

- Redesigned top bar.

### Fixed

- Favicons failing to load in Firefox, and the wrong fallback icon on failure.
- The search bar not shrinking in Firefox.

## [1.1.1] - 2026-05-11

### Added

- Favicons are cached.

### Changed

- Revised Groups view.

### Fixed

- A newly saved tab did not show up in search.
- The version number shown in the popup was wrong in one of the browsers.

## [1.1.0] - 2026-04-21

### Added

- Fuzzy search by title and URL.

### Fixed

- The search box was not focused when the popup opened in Firefox.

## [1.0.5] - 2026-02-27

### Fixed

- The badge count was not set when the browser started.
- Saved tabs were unavailable in private windows.

## [1.0.4] - 2026-02-22

### Added

- Save the current tab from the popup.

## [1.0.3] - 2025-08-30

### Changed

- Saved tabs and groups are stored in IndexedDB, moved over automatically from the old storage.
- Updated Groups list and editor.

### Fixed

- Scrollbar behaviour in Firefox.

## [1.0.2] - 2025-02-13

### Added

- Copy the URLs of your selected tabs.
- The badge turns green when a tab is saved.

### Changed

- Export moved into the ⋯ menu.
- Fewer permissions requested in Chrome.

### Fixed

- The Groups page was missing from release builds.
- The list order reversed after removing a tab.
- Groups did not show saved data.

## [1.0.1] - 2025-02-09

### Added

- Groups: named sets of URLs you can open together.

### Changed

- Updated look and icons.

### Fixed

- Styling problems in Firefox.
- Groups did not open their URLs.

## [1.0.0] - 2025-02-08

First release: save tabs with Ctrl+B, then search, open and remove them from the popup, and export
your list.
