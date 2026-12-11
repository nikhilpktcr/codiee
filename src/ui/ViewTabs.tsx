export type View = 'files' | 'code' | 'output'

const VIEWS: { view: View; label: string }[] = [
  { view: 'files', label: 'Files' },
  { view: 'code', label: 'Code' },
  { view: 'output', label: 'Output' },
]

/** Switches panels on small screens, which show one at a time. */
export function ViewTabs(p: { view: View; onView(view: View): void }) {
  return (
    <nav className="view-tabs" aria-label="Views">
      {VIEWS.map(({ view, label }) => (
        <button
          key={view}
          aria-current={view === p.view ? 'page' : undefined}
          onClick={() => p.onView(view)}
        >
          {label}
        </button>
      ))}
    </nav>
  )
}
