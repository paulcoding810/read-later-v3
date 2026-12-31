import { Fragment } from 'react'

export function Kbd({ children }) {
  return (
    <kbd className="border-line-strong bg-surface-raised text-fg-muted inline-flex h-5 min-w-5 items-center justify-center rounded-[4px] border border-b-2 px-1.5 font-sans text-[11px] font-medium">
      {children}
    </kbd>
  )
}

export function Combo({ keys }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {keys.map((key, i) => (
        <Fragment key={key + i}>
          {i > 0 && <span className="text-fg-subtle text-xs">+</span>}
          <Kbd>{key}</Kbd>
        </Fragment>
      ))}
    </span>
  )
}
