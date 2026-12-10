import { useState } from 'react'
import { Notice } from './Notice'

const CANCELLED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request']

export function SignIn({ onSignIn }: { onSignIn(): Promise<void> }) {
  const [error, setError] = useState('')

  async function signIn() {
    setError('')
    try {
      await onSignIn()
    } catch (e) {
      const code = (e as { code?: string }).code ?? ''
      if (!CANCELLED.includes(code)) setError(`Could not sign in. ${code}`)
    }
  }

  return (
    <Notice>
      <h1>codiee</h1>
      <button className="primary" onClick={signIn}>
        Sign in with Google
      </button>
      {error && <p role="alert">{error}</p>}
    </Notice>
  )
}
