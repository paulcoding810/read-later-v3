import { useEffect, useState } from 'react'
import ArrowIcon from '../assets/arrow_back.svg?react'
import CloseIcon from '../assets/close.svg?react'
import DeleteIcon from '../assets/delete.svg?react'
import EditIcon from '../assets/edit.svg?react'
import OpenInNewIcon from '../assets/open_in_new.svg?react'
import { messages } from '../background/message'
import { displayUrl } from '../utils/displayUrl'
import { getIcon } from '../utils/tabs'

function openUrls(urls) {
  chrome.runtime.sendMessage({ type: messages.OPEN_GROUP_URLS, urls })
}

function send(message) {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(message, (response) =>
      resolve(response ?? { success: false, error: chrome.runtime.lastError?.message }),
    )
  })
}

const actionClass =
  'flex size-6 items-center justify-center rounded-control text-fg-subtle transition-colors hover:bg-surface-raised hover:text-fg'

function GroupUrl({ url, name, onRemove }) {
  const [icon, setIcon] = useState('')
  const valid = url.startsWith('http')

  useEffect(() => {
    let alive = true
    if (valid) getIcon(url).then((src) => alive && setIcon(src))
    return () => {
      alive = false
    }
  }, [url, valid])

  return (
    <li className="group/url rounded-control hover:bg-surface-sunken flex h-7 items-center gap-2 pr-1 pl-2">
      {icon ? (
        <img src={icon} alt="" className="size-3.5 shrink-0 rounded-[3px]" />
      ) : (
        <span className="bg-surface-sunken size-3.5 shrink-0 rounded-[3px]" />
      )}
      <span
        className={`min-w-0 flex-1 truncate text-xs ${valid ? 'text-fg-muted' : 'text-danger'}`}
        title={url}
      >
        {valid ? displayUrl(url, { withPath: true }) : url}
      </span>
      <button
        aria-label={`Remove ${url} from ${name}`}
        className="text-fg-subtle hover:text-danger focus-visible:ring-accent/50 flex size-5 shrink-0 items-center justify-center rounded-[4px] opacity-0 group-hover/url:opacity-100 focus-visible:opacity-100 focus-visible:ring-2"
        onClick={(e) => {
          e.stopPropagation()
          onRemove()
        }}
      >
        <CloseIcon className="size-3" />
      </button>
    </li>
  )
}

export default function Group({ name, urls, onChanged, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState(name)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [error, setError] = useState(null)

  const run = async (message) => {
    const response = await send(message)
    if (!response.success) {
      setError(response.error ?? 'Something went wrong')
      return false
    }
    setError(null)
    onChanged()
    return true
  }

  const submitRename = async () => {
    if (draft.trim() === name) {
      setRenaming(false)
      return
    }
    if (await run({ type: messages.RENAME_GROUP, name, newName: draft })) setRenaming(false)
  }

  return (
    <div className="group border-line border-b last:border-b-0">
      <div
        className="hover:bg-surface-sunken flex h-10 cursor-pointer items-center gap-1.5 px-2"
        onClick={() => !renaming && setOpen(!open)}
      >
        <button
          aria-label={open ? `Hide the tabs in ${name}` : `Show the tabs in ${name}`}
          aria-expanded={open}
          className={actionClass}
          onClick={(e) => {
            e.stopPropagation()
            setOpen(!open)
          }}
        >
          <ArrowIcon
            className={`size-3.5 transition-transform [&_path]:fill-current ${
              open ? '-rotate-90' : 'rotate-180'
            }`}
          />
        </button>

        {renaming ? (
          <input
            autoFocus
            value={draft}
            aria-label="Group name"
            className="rounded-control border-accent bg-surface text-fg h-7 min-w-0 flex-1 border px-1.5 text-[13px] outline-none"
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitRename()
              if (e.key === 'Escape') {
                e.stopPropagation()
                setDraft(name)
                setRenaming(false)
              }
            }}
          />
        ) : (
          <button
            aria-label={`Open all ${urls.length} tabs in ${name}`}
            title={`Open all ${urls.length} tabs`}
            className="text-fg hover:text-accent min-w-0 truncate text-left text-[13px] font-medium focus-visible:underline focus-visible:outline-none"
            onClick={(e) => {
              e.stopPropagation()
              openUrls(urls)
            }}
            // A held key auto-repeats keydown, and each one would reopen the whole group.
            onKeyDown={(e) => e.repeat && e.preventDefault()}
          >
            {name}
          </button>
        )}
        <span className="bg-surface-sunken text-fg-subtle shrink-0 rounded-full px-1.5 text-[11px] leading-4">
          {urls.length}
        </span>

        <div className="flex-1" />

        <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
          {!renaming && !confirmingDelete && (
            <div className="hidden items-center gap-0.5 group-focus-within:flex group-hover:flex">
              <button
                aria-label={`Rename ${name}`}
                title="Rename"
                className={actionClass}
                onClick={() => {
                  setDraft(name)
                  setRenaming(true)
                }}
              >
                <EditIcon className="size-3.5 [&_path]:fill-current" />
              </button>
              <button
                aria-label={`Delete ${name}`}
                title="Delete group"
                className={`${actionClass} hover:!text-danger`}
                onClick={() => setConfirmingDelete(true)}
              >
                <DeleteIcon className="size-3.5 [&_path]:fill-current" />
              </button>
            </div>
          )}
          {confirmingDelete && (
            <button
              autoFocus
              className="rounded-control bg-danger h-6 px-2 text-xs font-medium text-white"
              onBlur={() => setConfirmingDelete(false)}
              onClick={() => run({ type: messages.DELETE_GROUP, name })}
            >
              Delete group?
            </button>
          )}
          <button
            title={`Open all ${urls.length} tabs`}
            aria-hidden="true"
            tabIndex={-1}
            className={actionClass}
            onClick={() => openUrls(urls)}
          >
            <OpenInNewIcon className="size-3.5 [&_path]:fill-current" />
          </button>
        </div>
      </div>

      {error && <p className="text-danger px-3 pb-2 text-xs">{error}</p>}

      {open && (
        <ul className="pb-2 pl-8">
          {urls.map((url) => (
            <GroupUrl
              key={url}
              url={url}
              name={name}
              onRemove={() => run({ type: messages.REMOVE_FROM_GROUP, name, url })}
            />
          ))}
        </ul>
      )}
    </div>
  )
}
