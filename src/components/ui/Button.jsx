const base =
  'inline-flex items-center justify-center gap-1.5 rounded-control font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:pointer-events-none disabled:opacity-50'

const variants = {
  primary: 'bg-accent text-white hover:bg-accent-strong dark:text-surface-sunken',
  secondary: 'border border-line-strong bg-surface-raised text-fg hover:bg-surface-sunken',
  ghost: 'text-fg-muted hover:bg-surface-sunken hover:text-fg',
  danger: 'text-danger hover:bg-danger-soft',
}

const sizes = {
  sm: 'h-7 px-2 text-xs',
  md: 'h-8 px-3 text-[13px]',
  lg: 'h-9 px-4 text-sm',
}

export function Button({ variant = 'secondary', size = 'md', className = '', ...props }) {
  return (
    <button className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...props} />
  )
}

export function IconButton({ active = false, size = 'md', className = '', ...props }) {
  const box = size === 'sm' ? 'size-7' : 'size-9'
  return (
    <button
      className={`${base} ${box} shrink-0 ${
        active
          ? 'bg-accent-soft text-accent'
          : 'text-fg-muted hover:bg-surface-sunken hover:text-fg'
      } ${className}`}
      {...props}
    />
  )
}

export const iconClass = 'size-4 shrink-0 [&_path]:fill-current'
