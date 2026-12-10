import type { ContentState } from '../storage/storage'

/** Whether code from Firestore should replace what is in the editor. Never replaces unsaved typing. */
export function shouldApplyRemote(p: {
  remote: ContentState
  current: string
  unsaved: boolean
}): boolean {
  return (
    p.remote.state === 'loaded' &&
    !p.remote.pendingWrites &&
    !p.unsaved &&
    p.remote.code !== p.current
  )
}
