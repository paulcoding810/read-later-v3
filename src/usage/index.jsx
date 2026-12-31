import React from 'react'
import ReactDOM from 'react-dom/client'
import '../tailwind.css'
import { Combo, Kbd } from '../components/ui/Kbd'
import { PageShell } from '../components/ui/PageShell'
import { isFirefox } from '../utils/browser'
import { createTab } from '../utils/tabs'

const Key = Kbd

function Section({ title, description, children }) {
  return (
    <section className="mb-6">
      <h2 className="text-fg text-[15px] font-semibold">{title}</h2>
      {description && (
        <p className="text-fg-muted mt-1 text-[13px] leading-relaxed">{description}</p>
      )}
      <dl className="divide-line border-line bg-surface rounded-panel mt-3 divide-y overflow-hidden border">
        {children}
      </dl>
    </section>
  )
}

function Row({ trigger, children }) {
  return (
    <div className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-6">
      <dt className="sm:w-52 sm:shrink-0">{trigger}</dt>
      <dd className="text-fg-muted [&_code]:text-fg [&_code]:bg-surface-sunken [&_strong]:text-fg text-[13px] leading-relaxed [&_code]:rounded-[4px] [&_code]:px-1 [&_strong]:font-medium">
        {children}
      </dd>
    </div>
  )
}

function Usage() {
  return (
    <PageShell current="usage.html" title="Shortcuts">
      <div>
        <Section
          title="Keyboard shortcuts"
          description="Suggested defaults — your browser may have assigned something else if a key was already taken."
        >
          <Row trigger={<Combo keys={['Ctrl', 'B']} />}>
            Save every highlighted tab in the current window. Tabs already saved are skipped, and
            the badge turns green for a new save, orange for a duplicate, or red for a tab that
            can't be saved — only web pages can, so not browser settings or local files. A page in
            Firefox Reader View is saved as the article it shows.
          </Row>
          <Row trigger={<Combo keys={['Ctrl', 'Shift', 'B']} />}>Open the Read Later popup.</Row>
        </Section>

        <p className="text-fg-muted -mt-3 mb-6 text-[13px] leading-relaxed">
          Both use the actual <Key>Control</Key> key on macOS, not <Key>⌘</Key>.{' '}
          {isFirefox() ? (
            <>
              To rebind them, open{' '}
              <code className="bg-surface-sunken text-fg rounded-[4px] px-1.5 py-0.5 text-xs">
                about:addons
              </code>{' '}
              in the address bar, click the gear icon, and choose{' '}
              <strong className="text-fg">Manage Extension Shortcuts</strong>
              . On Windows, note that <Combo keys={['Ctrl', 'B']} /> also opens the Bookmarks
              Sidebar, so you may want a different key here.
            </>
          ) : (
            <>
              To rebind them, open{' '}
              <button
                onClick={() => createTab('chrome://extensions/shortcuts', true)}
                className="bg-accent-soft text-accent cursor-pointer rounded-[4px] px-1.5 py-0.5 text-xs underline-offset-2 hover:underline"
              >
                chrome://extensions/shortcuts
              </button>
              .
            </>
          )}
        </p>

        <Section
          title="Opening a saved tab"
          description="Modifiers on a row in the saved list. They combine — Shift + Ctrl opens privately and removes the entry."
        >
          <Row
            trigger={<span className="text-fg text-[13px] font-medium">This page is saved</span>}
          >
            When the tab you are on is in your list, the popup says so at the top, with when you
            saved it and its tags. Remove takes it off the list, and Undo puts it back. The badge
            also stays green on a saved page, even after a reload or when you open it again later.
          </Row>
          <Row trigger={<Combo keys={['Click']} />}>
            Open in a background tab, right after the current one. The entry stays in the list.
          </Row>
          <Row trigger={<Combo keys={['↑', '↓', 'Enter']} />}>
            From the search box, the arrow keys move through the list and Enter opens the
            highlighted entry — or the top match while you are searching. Enter takes the same
            modifiers as a click.
          </Row>
          <Row trigger={<span className="text-fg text-[13px] font-medium">Edit title</span>}>
            The pencil on a row renames it. Enter saves, Escape keeps the old title, and an empty
            title is not saved. Search finds the new title straight away.
          </Row>
          <Row trigger={<Combo keys={['Shift', 'Click']} />}>
            Open in a new private window instead.
          </Row>
          <Row trigger={<Combo keys={['Ctrl / Alt / ⌘', 'Click']} />}>
            Open in a background tab and remove the entry from the list. Undo brings it back.
          </Row>
          <Row trigger={<Combo keys={['Tab', 'Enter']} />}>
            Reach a saved tab's title with <Key>Tab</Key> and press <Key>Enter</Key> to open it,
            without using the mouse. Tabbing through a row also reveals its buttons, so you can see
            where you are.
          </Row>
          <Row trigger={<span className="text-fg text-[13px] font-medium">Hover</span>}>
            Reveals a tag button, a copy button for the URL and a remove button, in the top-right of
            the row.
          </Row>
          <Row
            trigger={
              <span className="text-fg text-[13px] font-medium">The age beside the URL</span>
            }
          >
            How long ago you saved it. Hover it for the exact date and time.
          </Row>
        </Section>

        <Section
          title="Groups"
          description="A group is a named list of URLs you can reopen in one click."
        >
          <Row trigger={<span className="text-fg text-[13px] font-medium">Click a group</span>}>
            Open every URL in it, staggered a quarter-second apart so the browser keeps up.
          </Row>
          <Row trigger={<span className="text-fg text-[13px] font-medium">Hover a URL, ×</span>}>
            Remove that one URL from the group. The rest of the group is untouched.
          </Row>
          <Row trigger={<span className="text-fg text-[13px] font-medium">Pencil / bin</span>}>
            Rename the group, or delete it. Delete asks once more before it goes, and a rename to a
            name another group already uses is refused.
          </Row>
          <Row trigger={<span className="text-fg text-[13px] font-medium">Edit</span>}>
            Edit all groups as raw JSON, for larger changes. Saving replaces the whole set, so
            removing an entry there deletes that group.
          </Row>
          <Row trigger={<Combo keys={['Esc']} />}>Leave the group editor without saving.</Row>
        </Section>

        <Section
          title="Selecting several at once"
          description="Every row has a checkbox at its left edge, shown when you hover it."
        >
          <Row trigger={<span className="text-fg text-[13px] font-medium">Tick a row</span>}>
            A bar appears under the search box with what you can do to the selection. Selected rows
            stay selected while you search or change the tag filter, so you can gather things from
            several views before acting.
          </Row>
          <Row trigger={<span className="text-fg text-[13px] font-medium">Select all N</span>}>
            Ticks everything currently shown — filter first, then select all, to act on just that
            set.
          </Row>
          <Row trigger={<span className="text-fg text-[13px] font-medium">tag these…</span>}>
            Adds the tags to every selected row, keeping the tags they already carry. Spaces
            separate several, the same as the per-row input.
          </Row>
          <Row
            trigger={
              <span className="inline-flex flex-wrap items-center gap-1">
                <span className="text-fg text-[13px] font-medium">Untag</span>
                <Key>-tag</Key>
              </span>
            }
          >
            Removes those tags from every selected row instead. Click Untag beside the box, or start
            what you type with a minus — <strong>-done</strong> then Enter.
          </Row>
          <Row trigger={<span className="text-fg text-[13px] font-medium">Add to group</span>}>
            Puts the selected tabs' URLs into a group you pick or name.
          </Row>
          <Row trigger={<span className="text-fg text-[13px] font-medium">Copy links</span>}>
            Copies the selected rows as a Markdown list — one <code>- [title](address)</code> line
            each — ready to paste into notes, a chat or an email.
          </Row>
          <Row trigger={<span className="text-fg text-[13px] font-medium">Delete</span>}>
            Removes every selected row. Click Undo on the message that appears to put them back with
            their tags and dates — it lasts a few seconds and goes when the popup closes.
          </Row>
        </Section>

        <Section
          title="Tags"
          description="Free-form labels on a saved tab. They are lowercased, so Work and work are the same tag."
        >
          <Row trigger={<span className="text-fg text-[13px] font-medium">Hover, then +</span>}>
            Opens a small input under the URL. Separate tags with spaces — each space commits the
            one you just typed, so <strong>search docs js</strong> adds three. The input stays open
            until you dismiss it.
          </Row>
          <Row trigger={<Combo keys={['Esc']} />}>
            Close the input without adding. Clicking away discards what you typed too — only Space
            and <Key>Enter</Key> save.
          </Row>
          <Row trigger={<Combo keys={['Backspace']} />}>
            On an empty input, removes the last tag on that row.
          </Row>
          <Row trigger={<span className="text-fg text-[13px] font-medium">Click a tag</span>}>
            Show only tabs carrying it. A <strong>tag:</strong> pill appears under the search box —
            click its ×, or the same tag again, to clear it.
          </Row>
          <Row trigger={<span className="text-fg text-[13px] font-medium">Hover a tag, ×</span>}>
            Remove that tag from that row. To take it off many rows, select them and use Untag in
            the selection bar. A tag exists only as long as some tab carries it.
          </Row>
        </Section>

        <Section
          title="Popup menu"
          description="Behind the ⋯ button. The first pair acts on the tabs you have open; the second on what you have already saved."
        >
          <Row
            trigger={<span className="text-fg text-[13px] font-medium">Save Selected Tabs</span>}
          >
            Same as <Combo keys={['Ctrl', 'B']} />, without the keyboard.
          </Row>
          <Row
            trigger={
              <span className="text-fg text-[13px] font-medium">Save & Close Selected Tabs</span>
            }
          >
            Saves those tabs, then closes every one that is now in your list — including ones you
            had saved before. A tab that can't be saved stays open, so nothing is lost. It has no
            key by default; you can give it one in your browser's extension shortcuts settings.
          </Row>
          <Row
            trigger={
              <span className="text-fg text-[13px] font-medium">Save All Tabs in Window</span>
            }
          >
            Saves every tab in the current window, whether it is highlighted or not. Pinned tabs are
            left out, and tabs already saved are counted, not saved twice.
          </Row>
          <Row
            trigger={<span className="text-fg text-[13px] font-medium">Right-click a link</span>}
          >
            Save link to Read Later adds it to your list without opening it, titled with the link
            text. Right-click anywhere else on a page for Save page to Read Later.
          </Row>
          <Row
            trigger={
              <span className="text-fg text-[13px] font-medium">Copy Selected Tab URLs</span>
            }
          >
            Copies those same open tabs' URLs to the clipboard as a JSON array. It does not touch
            your saved list.
          </Row>
          <Row
            trigger={
              <span className="text-fg text-[13px] font-medium">Add Selected to Group…</span>
            }
          >
            Puts those same open tabs into a group. Pick an existing one or type a new name — the
            URLs are added to whatever the group already holds, and a URL it already has is not
            repeated.
          </Row>
          <Row
            trigger={
              <span className="text-fg text-[13px] font-medium">Oldest First / Newest First</span>
            }
          >
            Switches which end of the list comes first, by the date you saved each page. The choice
            is remembered. While you search, the best matches still come first.
          </Row>
          <Row
            trigger={<span className="text-fg text-[13px] font-medium">Open List in a Tab</span>}
          >
            Opens your list as a full page: wider, with whole addresses, and it stays put while you
            work through it. It refreshes whenever you come back to it.
          </Row>
          <Row trigger={<span className="text-fg text-[13px] font-medium">Download Backup</span>}>
            Writes every saved tab and every group to a JSON file.
          </Row>
          <Row
            trigger={<span className="text-fg text-[13px] font-medium">Restore or Import…</span>}
          >
            Opens a page for reading one of those files back. It also imports a Pocket export (CSV
            or HTML, with its tags and dates) and a bookmarks file exported from any browser.
            Entries are merged, never replaced: a tab whose URL you already have, or a group whose
            name is taken, is left alone. The summary counts those separately from entries it could
            not read, and turns red if anything was not imported.
          </Row>
          <Row
            trigger={<span className="text-fg text-[13px] font-medium">The version number</span>}
          >
            At the foot of the menu — click it to open the GitHub releases page and see what
            changed.
          </Row>
          <Row trigger={<span className="text-fg text-[13px] font-medium">Clear Icon Cache</span>}>
            Drops every stored favicon. They are fetched again, or re-read from your open tabs, as
            rows render.
          </Row>
        </Section>

        <Section title="Search" description="The box is focused the moment the popup opens.">
          <Row trigger={<span className="text-fg text-[13px] font-medium">Type anything</span>}>
            Fuzzy-matches against the title, the URL and the tags of saved tabs, so approximate
            spelling still finds the page.
          </Row>
          <Row trigger={<span className="text-fg text-[13px] font-medium">Type a tag name</span>}>
            Finds its tabs plus anything else that looks similar. Clicking a tag instead filters to
            exactly the tabs carrying it — typing is inclusive, clicking is exact.
          </Row>
          <Row trigger={<Key>space</Key>}>
            Several words narrow rather than widen: <strong>rust book</strong> finds entries
            matching <em>both</em>, not either.
          </Row>
          <Row trigger={<Key>=</Key>}>
            Exact match, no fuzziness. <strong>=rust</strong> is the quickest way to reach a tag,
            though it is not identical to clicking the chip — it also matches a tab whose title or
            URL is exactly <strong>rust</strong>. Only one tag at a time:{' '}
            <strong>=rust =docs</strong> finds nothing, even for a tab carrying both.
          </Row>
          <Row trigger={<Key>!</Key>}>
            Exclude. <strong>rust !book</strong> finds rust entries that aren't about books, and{' '}
            <strong>!done</strong> on its own hides everything tagged <strong>done</strong>. It
            matches titles and URLs too, so a tab titled "Done deal" is hidden as well.
          </Row>
          <Row trigger={<Key>|</Key>}>
            Either. <strong>rust | docs</strong> finds entries matching one or the other.
          </Row>
          <Row
            trigger={
              <span className="inline-flex flex-wrap items-center gap-1">
                <Key>^</Key>
                <Key>$</Key>
              </span>
            }
          >
            Anchor to the start or end — <strong>^Fuse</strong> begins with it,{' '}
            <strong>docs$</strong> ends with it. One consequence of all this: punctuation-heavy
            literals like <strong>C++</strong> are read as operators and won't match.
          </Row>
        </Section>
      </div>
    </PageShell>
  )
}

ReactDOM.createRoot(document.getElementById('app')).render(
  <React.StrictMode>
    <Usage />
  </React.StrictMode>,
)
