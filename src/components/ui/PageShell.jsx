import DarkMode from '../../assets/dark_mode.svg?react'
import LightMode from '../../assets/light_mode.svg?react'
import { useDarkMode } from '../../hooks/useDarkMode'
import { IconButton, iconClass } from './Button'

const pages = [
  { file: 'popup.html?view=tab', label: 'Saved' },
  { file: 'groups.html', label: 'Groups' },
  { file: 'usage.html', label: 'Shortcuts' },
  { file: 'backup.html', label: 'Backup' },
]

export function PageShell({ current, title, actions, children }) {
  const { darkMode, toggle } = useDarkMode()
  return (
    <div className="bg-surface-sunken text-fg min-h-screen">
      <header className="border-line bg-surface/90 sticky top-0 z-20 border-b backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-4">
          <img src="/img/logo-32.png" alt="" className="size-6" />
          <span className="text-sm font-semibold">Read Later</span>
          <nav className="ml-2 flex items-center gap-0.5">
            {pages.map((page) => (
              <a
                key={page.file}
                href={`/${page.file}`}
                aria-current={page.file === current ? 'page' : undefined}
                className={`rounded-control px-2.5 py-1.5 text-[13px] transition-colors ${
                  page.file === current
                    ? 'bg-accent-soft text-accent font-medium'
                    : 'text-fg-muted hover:bg-surface-sunken hover:text-fg'
                }`}
              >
                {page.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            {actions}
            <IconButton title={darkMode ? 'Light Mode' : 'Dark Mode'} onClick={toggle}>
              {darkMode ? <LightMode className={iconClass} /> : <DarkMode className={iconClass} />}
            </IconButton>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">
        {title && <h1 className="mb-6 text-2xl font-semibold tracking-tight">{title}</h1>}
        {children}
      </main>
    </div>
  )
}

export function Card({ title, description, children, className = '' }) {
  return (
    <section className={`rounded-panel border-line bg-surface border p-5 ${className}`}>
      {title && <h2 className="text-[15px] font-semibold">{title}</h2>}
      {description && (
        <p className="text-fg-muted mt-1 text-[13px] leading-relaxed">{description}</p>
      )}
      {children && <div className={title || description ? 'mt-4' : ''}>{children}</div>}
    </section>
  )
}
