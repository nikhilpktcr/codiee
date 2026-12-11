import {
  deleteUser,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth'
import { useEffect, useState } from 'react'
import { auth, clearLocalData } from '../firebase'

export function useAuth() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(auth !== null)

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, (u) => {
      setUser(u)
      setLoading(false)
    })
  }, [])

  return {
    user,
    loading,
    signIn: async () => {
      if (auth) await signInWithPopup(auth, new GoogleAuthProvider())
    },
    signOut: async () => {
      if (auth) await signOut(auth)
    },
    /** Signs in again as the same person. Firebase requires this shortly before deleting. */
    confirmIdentity: async () => {
      if (auth?.currentUser) await reauthenticateWithPopup(auth.currentUser, new GoogleAuthProvider())
    },
    /** Deletes the account. Delete its data first, because this ends access to it. */
    remove: async () => {
      if (!auth?.currentUser) return
      await deleteUser(auth.currentUser)
      await clearLocalData()
      location.replace('/')
    },
  }
}
