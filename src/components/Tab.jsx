import { useState, useEffect, useRef } from 'react'
import CloseIcon from '../assets/close.svg?react'
import CopyIcon from '../assets/copy.svg?react'
import CheckIcon from '../assets/check.svg?react'
import AddIcon from '../assets/add.svg?react'
import EditIcon from '../assets/edit.svg?react'
import { absoluteDate, relativeDate } from '../utils/date'
import { displayUrl } from '../utils/displayUrl'
import { MAX_TAGS, MAX_TAG_LENGTH, normalizeTags, suggestTags } from '../utils/tags'
import { createTab, getIcon, s2IconUrl } from '../utils/tabs'
import { Chip, SuggestionChip } from './ui/Chip'

const actionClass =
  'flex size-6 items-center justify-center rounded-control text-fg-subtle transition-colors hover:bg-surface-raised hover:text-fg'

export default function Tab({
  title,
  url,
  date,
  tags = [],
  selected = false,
  active = false,
  wide = false,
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

  const tint = active
    ? 'bg-accent-soft shadow-[inset_2px_0_0_var(--accent)]'
    : selected
      ? 'bg-accent-soft'
      : 'hover:bg-surface-sunken'

  return (
    <div
      data-row
      ref={rowRef}
      aria-current={active || undefined}
      onClick={handleClick}
      className={`group border-line relative flex cursor-pointer items-start gap-2.5 border-b px-2.5 py-2 transition-colors last:border-b-0 ${tint}`}
    >
      <div className="relative mt-px size-4 shrink-0">
        {iconSrc ? (
          <img
            className={`size-4 rounded-[3px] transition-opacity ${
              selected ? 'opacity-0' : 'group-focus-within:opacity-0 group-hover:opacity-0'
            }`}
            src={iconSrc}
            alt=""
            onError={() => setFailedSrc(iconSrc)}
          />
        ) : (
          <span
            className={`bg-surface-sunken block size-4 rounded-[3px] ${
              selected ? 'opacity-0' : 'group-focus-within:opacity-0 group-hover:opacity-0'
            }`}
          />
        )}
        <button
          aria-label={selected ? 'Deselect' : 'Select'}
          aria-pressed={selected}
          onClick={(e) => {
            e.stopPropagation()
            onToggleSelect()
          }}
          className={`absolute inset-0 flex items-center justify-center rounded-[4px] border transition-opacity ${
            selected
              ? 'border-accent bg-accent text-white opacity-100'
              : 'border-line-strong bg-surface opacity-0 group-focus-within:opacity-100 group-hover:opacity-100'
          }`}
        >
          {selected && <CheckIcon className="size-3" />}
        </button>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex h-4 items-center gap-2">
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
              className="rounded-control border-accent bg-surface text-fg -mx-1 h-6 min-w-0 flex-1 border px-1 text-[13px] font-medium outline-none"
            />
          ) : (
            <button
              title={title}
              onClick={(e) => {
                e.stopPropagation()
                handleClick(e)
              }}
              className="text-fg min-w-0 flex-1 truncate text-left text-[13px] leading-4 font-medium focus-visible:underline focus-visible:outline-none"
            >
              {title}
            </button>
          )}

          {!renaming && (
            <>
              {saved && (
                <span
                  title={absoluteDate(date)}
                  className="text-fg-subtle shrink-0 text-[11px] group-focus-within:hidden group-hover:hidden"
                >
                  {saved}
                </span>
              )}
              <div
                data-row-actions
                className="-my-1 hidden shrink-0 items-center group-focus-within:flex group-hover:flex"
              >
                {tags.length < MAX_TAGS && (
                  <button
                    aria-label="Add tag"
                    title="Add tag"
                    className={actionClass}
                    onClick={(e) => {
                      e.stopPropagation()
                      setIsAdding(true)
                    }}
                  >
                    <AddIcon className="size-3.5 [&_*]:stroke-current" />
                  </button>
                )}
                <button
                  aria-label="Edit title"
                  title="Edit title"
                  className={actionClass}
                  onClick={(e) => {
                    e.stopPropagation()
                    setRenaming(true)
                  }}
                >
                  <EditIcon className="size-3.5 [&_path]:fill-current" />
                </button>
                <button
                  aria-label={isCopied ? 'URL copied' : 'Copy URL'}
                  title={isCopied ? 'Copied' : 'Copy URL'}
                  className={actionClass}
                  onClick={handleCopy}
                >
                  {isCopied ? (
                    <CheckIcon className="text-success size-3.5" />
                  ) : (
                    <CopyIcon className="size-3.5 [&_path]:fill-current" />
                  )}
                </button>
                <button
                  aria-label={`Remove ${title}`}
                  title="Remove"
                  className={`${actionClass} hover:!text-danger`}
                  onClick={(e) => {
                    e.stopPropagation()
                    onRemove()
                  }}
                >
                  <CloseIcon className="size-3.5" />
                </button>
              </div>
            </>
          )}
        </div>

        <div
          className="mt-1 flex min-w-0 flex-wrap items-center gap-1"
          onClick={(e) => (tags.length || isAdding ? e.stopPropagation() : undefined)}
        >
          <span className="text-fg-subtle mr-0.5 max-w-full truncate text-[11.5px] leading-4">
            {displayUrl(url, { withPath: wide })}
          </span>
          {tags.map((tag) => (
            <Chip
              key={tag}
              onClick={() => onTagClick(tag)}
              onRemove={() => commitTags(tags.filter((t) => t !== tag))}
              removeLabel={`Remove tag ${tag}`}
            >
              {tag}
            </Chip>
          ))}
          {isAdding && (
            <input
              autoFocus
              value={draft}
              maxLength={MAX_TAG_LENGTH}
              placeholder="tag"
              className="border-accent bg-surface text-fg h-[18px] w-20 rounded-full border px-1.5 text-[11px] outline-none"
              onClick={(e) => e.stopPropagation()}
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
              <SuggestionChip key={tag} onPick={() => commitTags([...tags, tag])}>
                {tag}
              </SuggestionChip>
            ))}
        </div>
      </div>
    </div>
  )
}
