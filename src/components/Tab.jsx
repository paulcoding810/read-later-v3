import { useState, useEffect, useRef } from 'react'
import CloseIcon from '../assets/close.svg?react'
import CopyIcon from '../assets/copy.svg?react'
import CheckIcon from '../assets/check.svg?react'
import AddIcon from '../assets/add.svg?react'
import EditIcon from '../assets/edit.svg?react'
import { absoluteDate, relativeDate } from '../utils/date'
import { MAX_TAGS, MAX_TAG_LENGTH, normalizeTags, suggestTags } from '../utils/tags'
import { createTab, getIcon, s2IconUrl } from '../utils/tabs'

export default function Tab({
  title,
  url,
  date,
  tags = [],
  selected = false,
  active = false,
  onToggleSelect,
  onRemove,
  onTagsChange,
  onTitleChange,
  knownTags = [],
  onTagClick,
}) {
  const [isCopied, setIsCopied] = useState(false)
  const [icon, setIcon] = useState('')
  const [failedSrc, setFailedSrc] = useState(null)
  const [isAdding, setIsAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [renaming, setRenaming] = useState(false)
  const rowRef = useRef(null)

  useEffect(() => {
    if (active) rowRef.current?.scrollIntoView({ block: 'nearest' })
  }, [active])

  useEffect(() => {
    setFailedSrc(null)

    let alive = true
    getIcon(url).then((src) => {
      if (alive) setIcon(src)
    })
    return () => {
      alive = false
    }
  }, [url])

  // Empty until the cache lookup resolves, then the remote service only as a last
  // resort. Tracks the failing src rather than a boolean so a late-arriving icon still
  // gets its chance to render, and so a failing fallback can't loop.
  const iconSrc = icon && icon !== failedSrc ? icon : failedSrc ? s2IconUrl(url) : ''
  const saved = relativeDate(date)

  const handleClick = (event) => {
    createTab(url, false, event.shiftKey)
    if (event.altKey || event.metaKey || event.ctrlKey) {
      onRemove()
    }
  }

  const handleCopy = async (e) => {
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(url)
      setIsCopied(true)
      setTimeout(() => setIsCopied(false), 2000)
    } catch (err) {
      console.error('Failed to copy text: ', err)
    }
  }

  const commitTags = (next) => {
    onTagsChange(normalizeTags(next))
    setDraft('')
  }

  const handleTagKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (draft.trim()) commitTags([...tags, draft])
      return
    }
    if (event.key === 'Escape') {
      event.stopPropagation()
      setDraft('')
      setIsAdding(false)
      return
    }
    if (event.key === 'Backspace' && !draft && tags.length > 0) {
      commitTags(tags.slice(0, -1))
    }
  }

  return (
    <div
      className={`group relative mb-1 flex cursor-pointer flex-row items-center gap-2 rounded-sm border p-2 text-black transition-colors hover:border-gray-300 hover:bg-gray-50 active:bg-blue-50 dark:text-gray-200 dark:hover:border-gray-600 dark:hover:bg-gray-700 dark:active:bg-blue-950/40 ${
        selected
          ? 'border-blue-300 bg-blue-50 dark:border-blue-800 dark:bg-blue-950/30'
          : 'border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800'
      } ${active ? 'ring-2 ring-blue-400 dark:ring-blue-500' : ''}`}
      ref={rowRef}
      aria-current={active || undefined}
      onClick={handleClick}
    >
      <button
        aria-label={selected ? 'Deselect' : 'Select'}
        aria-pressed={selected}
        onClick={(e) => {
          e.stopPropagation()
          onToggleSelect()
        }}
        className={`flex size-4 shrink-0 items-center justify-center rounded-xs border transition-opacity ${
          selected
            ? 'border-blue-500 bg-blue-500 text-white opacity-100'
            : 'border-gray-300 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 dark:border-gray-500'
        }`}
      >
        {selected && <CheckIcon className="size-3" />}
      </button>
      {iconSrc ? (
        <img
          className="h-6 w-6 shrink-0"
          src={iconSrc}
          alt=""
          onError={() => setFailedSrc(iconSrc)}
        />
      ) : (
        <div className="h-6 w-6 shrink-0" />
      )}
      <div className="min-w-0 flex-1">
        {renaming ? (
          <input
            autoFocus
            defaultValue={title}
            aria-label="Title"
            maxLength={500}
            onFocus={(e) => e.target.select()}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') {
                e.stopPropagation()
                e.currentTarget.value = title
                e.currentTarget.blur()
              }
            }}
            onBlur={(e) => {
              setRenaming(false)
              const next = e.target.value.trim()
              if (next && next !== title) onTitleChange(next)
            }}
            className="block w-full rounded-sm border border-blue-400 px-1 text-sm font-medium text-gray-900 outline-hidden dark:bg-gray-900 dark:text-gray-100"
          />
        ) : (
          <button
            title={title}
            onClick={(e) => {
              e.stopPropagation()
              handleClick(e)
            }}
            className="block w-full overflow-hidden text-left text-sm font-medium text-ellipsis whitespace-nowrap text-gray-900 focus-visible:underline dark:text-gray-100"
          >
            {title}
          </button>
        )}
        <div className="flex items-baseline gap-1.5 text-xs text-gray-500 dark:text-gray-300">
          <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">
            {url}
          </span>
          {saved && (
            <span title={absoluteDate(date)} className="shrink-0 text-gray-400 dark:text-gray-500">
              {saved}
            </span>
          )}
        </div>
        {(tags.length > 0 || isAdding) && (
          <div
            className="mt-1 flex flex-wrap items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            {tags.map((tag) => (
              <span
                key={tag}
                className="flex items-center gap-0.5 rounded-full bg-gray-100 px-1.5 py-0.5 text-xs text-gray-500 dark:bg-gray-700 dark:text-gray-400"
              >
                <button
                  className="hover:text-blue-600 dark:hover:text-blue-300"
                  onClick={(e) => {
                    e.stopPropagation()
                    onTagClick(tag)
                  }}
                >
                  {tag}
                </button>
                <button
                  aria-label={`Remove tag ${tag}`}
                  className="opacity-0 transition-opacity group-hover:opacity-100 hover:text-red-500"
                  onClick={(e) => {
                    e.stopPropagation()
                    commitTags(tags.filter((t) => t !== tag))
                  }}
                >
                  <CloseIcon className="size-3" />
                </button>
              </span>
            ))}
            {isAdding && (
              <input
                autoFocus
                value={draft}
                maxLength={MAX_TAG_LENGTH}
                placeholder="tag"
                className="w-20 rounded-full border border-gray-300 px-1.5 py-0.5 text-xs outline-hidden dark:border-gray-600 dark:bg-gray-800"
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={handleTagKeyDown}
                onBlur={() => {
                  setIsAdding(false)
                  setDraft('')
                }}
              />
            )}
            {isAdding &&
              suggestTags(knownTags, draft, tags, 4).map((tag) => (
                <button
                  key={tag}
                  className="rounded-full border border-dashed border-gray-300 px-1.5 py-0.5 text-xs text-gray-500 hover:border-blue-400 hover:text-blue-600 dark:border-gray-600 dark:text-gray-400"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation()
                    commitTags([...tags, tag])
                  }}
                >
                  {tag}
                </button>
              ))}
          </div>
        )}
      </div>
      <div
        className={`absolute top-1 right-1 flex gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 ${renaming ? 'hidden' : ''}`}
      >
        {tags.length < MAX_TAGS && (
          <button
            aria-label="Add tag"
            className="dark:hover:bg-blue rounded-sm border border-gray-200 bg-white p-1 text-blue-400 shadow-sm transition-all hover:bg-blue-50 hover:text-blue-600 dark:border-gray-700 dark:bg-gray-900 dark:text-blue-300 dark:hover:border-blue-800"
            onClick={(e) => {
              e.stopPropagation()
              setIsAdding(true)
            }}
          >
            <AddIcon className="h-4 w-4" alt="Add tag" title="Add tag" />
          </button>
        )}
        <button
          aria-label="Edit title"
          className="dark:hover:bg-blue rounded-sm border border-gray-200 bg-white p-1 text-blue-400 shadow-sm transition-all hover:bg-blue-50 hover:text-blue-600 dark:border-gray-700 dark:bg-gray-900 dark:text-blue-300 dark:hover:border-blue-800"
          onClick={(e) => {
            e.stopPropagation()
            setRenaming(true)
          }}
        >
          <EditIcon className="h-4 w-4 [&_path]:fill-current" />
        </button>
        <button
          aria-label={isCopied ? 'URL copied' : 'Copy URL'}
          className="dark:hover:bg-blue rounded-sm border border-gray-200 bg-white p-1 text-blue-400 shadow-sm transition-all hover:bg-blue-50 hover:text-blue-600 dark:border-gray-700 dark:bg-gray-900 dark:text-blue-300 dark:hover:border-blue-800"
          onClick={handleCopy}
        >
          {isCopied ? (
            <CheckIcon className="h-4 w-4" alt="Copied" title="Copied" />
          ) : (
            <CopyIcon className="h-4 w-4" alt="Copy URL" title="Copy URL" />
          )}
        </button>
        <button
          aria-label={`Remove ${title}`}
          className="dark:hover:bg-red rounded-sm border border-gray-200 bg-white p-1 text-red-400 shadow-sm transition-all hover:bg-red-50 hover:text-red-600 dark:border-gray-700 dark:bg-gray-900 dark:text-red-300 dark:hover:border-red-800"
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
        >
          <CloseIcon className="h-4 w-4" alt="Remove Tab" title="Remove Tab" />
        </button>
      </div>
    </div>
  )
}
