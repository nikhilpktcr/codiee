import { initializeApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import {
  clearIndexedDbPersistence,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate,
  type Firestore,
} from 'firebase/firestore'

const env = import.meta.env
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}

export const firebaseReady = Object.values(config).every(Boolean)

const app = firebaseReady ? initializeApp(config) : null

export const auth: Auth | null = app && getAuth(app)
export const db: Firestore | null =
  app &&
  initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  })

/** Removes the copy of a person's files from this device. The page must reload afterwards. */
export async function clearLocalData() {
  try {
    localStorage.clear()
    if (!db) return
    await terminate(db)
    await clearIndexedDbPersistence(db)
  } catch {
    // Another tab may be using it. The account is gone either way.
  }
}
