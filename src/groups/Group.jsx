import { useState } from 'react'
import CloseIcon from '../assets/close.svg?react'
import DeleteIcon from '../assets/delete.svg?react'
import EditIcon from '../assets/edit.svg?react'
import { messages } from '../background/message'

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

const iconButton =
  'rounded-sm p-0.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-gray-700 dark:hover:text-gray-200'

export default function Group({ name, urls, onChanged }) {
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
    <div
      className="cursor-pointer rounded-lg border bg-white p-3 transition-shadow hover:shadow-md dark:border-gray-700 dark:bg-gray-800"
      onClick={() => !renaming && openUrls(urls)}
    >
      <div className="mb-2 flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
        {renaming ? (
          <input
            autoFocus
            value={draft}
            aria-label="Group name"
            className="min-w-0 flex-1 rounded-sm border border-gray-300 px-1.5 py-0.5 text-sm outline-hidden dark:border-gray-600 dark:bg-gray-900"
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
            className="min-w-0 truncate text-left text-blue-600 focus-visible:underline dark:text-blue-300"
            onClick={() => openUrls(urls)}
            // A held key auto-repeats keydown, and each one would reopen the whole group.
            onKeyDown={(e) => e.repeat && e.preventDefault()}
          >
            {name}
          </button>
        )}
        <span className="rounded-full bg-gray-100 px-1.5 py-0.5 text-xs text-gray-500 dark:bg-gray-700 dark:text-gray-400">
          {urls.length}
        </span>
        <div className="flex-1" />
        {!renaming && (
          <button
            aria-label={`Rename ${name}`}
            className={iconButton}
            onClick={() => {
              setDraft(name)
              setRenaming(true)
            }}
          >
            <EditIcon className="size-4 [&_path]:fill-current" />
          </button>
        )}
        {confirmingDelete ? (
          <button
            autoFocus
            className="rounded-sm bg-red-500 px-1.5 py-0.5 text-xs text-white hover:bg-red-600"
            onBlur={() => setConfirmingDelete(false)}
            onClick={() => run({ type: messages.DELETE_GROUP, name })}
          >
            Delete group?
          </button>
        ) : (
          <button
            aria-label={`Delete ${name}`}
            className={`${iconButton} hover:text-red-500`}
            onClick={() => setConfirmingDelete(true)}
          >
            <DeleteIcon className="size-4 [&_path]:fill-current" />
          </button>
        )}
      </div>

      {error && (
        <p className="mb-1 text-xs text-red-500" onClick={(e) => e.stopPropagation()}>
          {error}
        </p>
      )}

      <ul className="space-y-0.5">
        {urls.map((url) => (
          <li
            key={url}
            className="group/url flex items-center gap-1 text-xs text-gray-600 dark:text-gray-400"
          >
            <span className="min-w-0 flex-1 truncate" title={url}>
              {url.startsWith('http') ? url : <span className="text-red-400">{url}</span>}
            </span>
            <button
              aria-label={`Remove ${url} from ${name}`}
              className="shrink-0 rounded-sm opacity-0 group-hover/url:opacity-100 hover:text-red-500 focus-visible:opacity-100"
              onClick={(e) => {
                e.stopPropagation()
                run({ type: messages.REMOVE_FROM_GROUP, name, url })
              }}
            >
              <CloseIcon className="size-3" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
