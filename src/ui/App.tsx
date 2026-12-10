import { useMemo, useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { db, firebaseReady } from '../firebase'
import { createStorage } from '../storage/storage'
import { NoAccess, Notice } from './Notice'
import { SignIn } from './SignIn'
import { Workspace } from './Workspace'

export function App() {
  const { user, loading, signIn, signOut } = useAuth()
  const [deniedUid, setDeniedUid] = useState<string | null>(null)
  const uid = user?.uid
  const storage = useMemo(() => (db && uid ? createStorage(db, uid) : null), [uid])

  if (!firebaseReady) return <Notice>Firebase is not configured. See README.</Notice>
  if (loading) return <Notice>Loading...</Notice>
  if (!storage || !uid) return <SignIn onSignIn={signIn} />
  if (deniedUid === uid) return <NoAccess uid={uid} onSignOut={signOut} />
  return (
    <Workspace key={uid} storage={storage} onDenied={() => setDeniedUid(uid)} onSignOut={signOut} />
  )
}
