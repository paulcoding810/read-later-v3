import CloseIcon from '../../assets/close.svg?react'

export function Chip({ children, onClick, onRemove, removeLabel, tone = 'neutral', title }) {
  const tones = {
    neutral: 'bg-surface-sunken text-fg-muted',
    accent: 'bg-accent-soft text-accent',
  }
  return (
    <span
      className={`group/chip inline-flex max-w-full items-center gap-0.5 rounded-full px-1.5 py-px text-[11px] leading-4 ${tones[tone]}`}
    >
      <button
        type="button"
        title={title}
        className="hover:text-accent truncate"
        onClick={(e) => {
          e.stopPropagation()
          onClick?.(e)
        }}
      >
        {children}
      </button>
      {onRemove && (
        <button
          type="button"
          aria-label={removeLabel}
          className="hover:text-danger focus-visible:text-danger inline-flex w-0 overflow-hidden opacity-0 outline-none group-hover/chip:w-3 group-hover/chip:opacity-100 focus-visible:w-3 focus-visible:opacity-100"
          onClick={(e) => {
            e.stopPropagation()
            onRemove()
          }}
        >
          <CloseIcon className="size-3" />
        </button>
      )}
    </span>
  )
}

export function SuggestionChip({ children, onPick }) {
  return (
    <button
      type="button"
      className="border-line-strong text-fg-subtle hover:border-accent hover:text-accent rounded-full border border-dashed px-1.5 py-px text-[11px] leading-4"
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        e.stopPropagation()
        onPick()
      }}
    >
      {children}
    </button>
  )
}
