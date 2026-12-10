import type { Storage } from '../storage/storage'

export function Workspace(_: { storage: Storage; onDenied(): void; onSignOut(): Promise<void> }) {
  return <main />
}
