import type { ReactNode } from 'react'

/** A message that takes the whole screen. */
export function Notice({ children }: { children: ReactNode }) {
  return (
    <main className="notice">
      <div className="clay notice-card">{children}</div>
    </main>
  )
}

export function NoAccess({ uid, onSignOut }: { uid: string; onSignOut(): void }) {
  return (
    <Notice>
      <p>This account does not have access. Your user ID:</p>
      <p>
        <code>{uid}</code> 
        <button className="clay-button small" onClick={() => navigator.clipboard.writeText(uid)}>
          Copy
        </button>
      </p>
      <p>Add it to the access list described in the README, then reload this page.</p>
      <button className="clay-button" onClick={onSignOut}>
        Sign out
      </button>
    </Notice>
  )
}
