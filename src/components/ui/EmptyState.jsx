import EmptyIcon from '../../assets/empty.svg?react'

export function EmptyState({ title, children }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <EmptyIcon aria-hidden="true" className="size-12 opacity-40" />
      <p className="text-fg text-[13px] font-medium">{title}</p>
      {children && (
        <div className="text-fg-subtle flex flex-col items-center gap-1 text-xs">{children}</div>
      )}
    </div>
  )
}
