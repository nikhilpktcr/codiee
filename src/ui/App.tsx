import { lazy, Suspense, useMemo, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { db, firebaseReady } from '../firebase'
import { createStorage } from '../storage/storage'
import { Contact } from './Contact'
import { NoAccess, Notice } from './Notice'
import { Privacy } from './Privacy'
import { SignIn } from './SignIn'
import { useAppHeight } from './useNarrow'

// The editor is large, so load it only after sign-in.
const Workspace = lazy(() => import('./Workspace').then((m) => ({ default: m.Workspace })))

export function App() {
  useAppHeight()
  const { user, loading, signIn, signOut, confirmIdentity, remove } = useAuth()
  const [deniedUid, setDeniedUid] = useState<string | null>(null)
  const uid = user?.uid
  const storage = useMemo(() => (db && uid ? createStorage(db, uid) : null), [uid])

  if (location.pathname === '/privacy') return <Privacy />
  if (location.pathname === '/contact') return <Contact />
  if (!firebaseReady) return <Notice>Firebase is not configured. See README.</Notice>
  if (loading) return <Notice>Loading...</Notice>
  if (!storage || !user || !uid) return <SignIn onSignIn={signIn} />
  if (deniedUid === uid) return <NoAccess onSignOut={signOut} />
  return (
    <Suspense fallback={<Notice>Loading...</Notice>}>
      <Workspace
        key={uid}
        storage={storage}
        account={{
          name: user.displayName ?? user.email ?? 'You',
          email: user.email,
          photo: user.photoURL,
          confirmIdentity,
          remove,
        }}
        onDenied={() => setDeniedUid(uid)}
        onSignOut={signOut}
      />
    </Suspense>
  )
}
