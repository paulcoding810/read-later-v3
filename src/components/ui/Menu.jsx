import { useEffect } from 'react'

export function Menu({ onClose, children, className = '' }) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <>
      <button
        aria-label="Close menu"
        className="fixed inset-0 z-40 cursor-default"
        onClick={onClose}
      />
      <div
        role="menu"
        className={`rounded-panel border-line bg-surface-raised absolute z-50 flex max-h-[520px] w-60 flex-col overflow-y-auto border p-1 shadow-[0_12px_32px_-8px_rgb(0_0_0/0.25)] ${className}`}
      >
        {children}
      </div>
    </>
  )
}

export function MenuSection({ label, children }) {
  return (
    <div className="border-line flex flex-col border-b py-0.5 last:border-b-0">
      {label && (
        <div className="text-fg-subtle px-2 pt-1 pb-0.5 text-[10px] font-semibold tracking-wide uppercase">
          {label}
        </div>
      )}
      {children}
    </div>
  )
}

export function MenuItem({ icon, label, hint, onClick, tone = 'default' }) {
  return (
    <button
      role="menuitem"
      title={hint}
      onClick={onClick}
      className={`rounded-control hover:bg-surface-sunken flex h-[30px] items-center gap-2 px-2 text-left text-[13px] transition-colors ${
        tone === 'danger' ? 'text-danger' : 'text-fg'
      }`}
    >
      <span className={tone === 'danger' ? 'text-danger' : 'text-fg-subtle'}>{icon}</span>
      <span className="truncate">{label}</span>
    </button>
  )
}
