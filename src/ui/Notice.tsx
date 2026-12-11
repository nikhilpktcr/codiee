import type { ReactNode } from 'react'

/** A message that takes the whole screen. */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <main className="notice">
      <div className="clay notice-card">{children}</div>
    </main>
  )
}

export function NoAccess({ onSignOut }: { onSignOut(): void }) {
  return (
    <Notice>
      <p>codiee could not open your files.</p>
      <button className="clay-button primary" onClick={() => location.reload()}>
        Try again
      </button>
      <button className="clay-button" onClick={onSignOut}>
        Sign out
      </button>
    </Notice>
  )
}
