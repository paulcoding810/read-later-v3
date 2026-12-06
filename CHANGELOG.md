# Changelog

Notable changes to Read Later. Firefox builds carry the same changes under a `3.x` version number,
so Chrome `1.4.0` is Firefox `3.4.0`.

To release, add a section headed `## [x.y.z] - YYYY-MM-DD` and push the matching `vx.y.z` tag. The
release workflow publishes that section as the GitHub release notes, and fails if it is missing.

Entries before 1.4.0 were reconstructed from the git history.

## [Unreleased]

### Added

- Undo after removing or deleting saved tabs. The tabs come back with their tags and save dates.
- A short message confirms tagging, untagging, adding to a group, saving and copying URLs.
- Save & Close Selected Tabs in the ⋯ menu saves the tabs, then closes the ones that are in your
  list. A tab that can't be saved stays open. It has no default key; you can assign one in your
  browser's extension shortcuts.
- When the tab you are on is saved, the popup says so at the top with the date and tags, and a
  Remove button. The badge stays green on saved pages after a reload or a later visit.

### Fixed

- Failed tag, untag, delete, save and backup actions now say so instead of doing nothing.
- Saving a page in Firefox Reader View saved nothing. It now saves the article.
- Saving a tab that isn't a web page (browser settings, a local file) said "All already saved".
  It now says the tab can't be saved and turns the badge red, and a mixed selection says how many
  were left out.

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
