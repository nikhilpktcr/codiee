import type { ReactNode } from 'react'

/** A message that takes the whole screen. */
export function Notice({ children }: { children: ReactNode }) {
  return <main className="notice">{children}</main>
}

export function NoAccess({ uid, onSignOut }: { uid: string; onSignOut(): void }) {
  return (
    <Notice>
      <p>This account does not have access. Your user ID:</p>
      <p>
        <code>{uid}</code> <button onClick={() => navigator.clipboard.writeText(uid)}>Copy</button>
      </p>
      <p>Add it to the access list described in the README, then reload this page.</p>
      <button onClick={onSignOut}>Sign out</button>
    </Notice>
  )
}
