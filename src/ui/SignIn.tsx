import { useState } from 'react'
import { GoogleIcon } from './icons'
import { LoginScene } from './LoginScene'
import { Logo } from './Logo'

const CANCELLED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request']

export function SignIn({ onSignIn }: { onSignIn(): Promise<void> }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function signIn() {
    setError('')
    setBusy(true)
    try {
      await onSignIn()
    } catch (e) {
      const code = (e as { code?: string }).code ?? ''
      if (!CANCELLED.includes(code)) setError(`Could not sign in. ${code}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login">
      <section className="login-words">
        <Logo />
        <h1>Practise coding without hints.</h1>
        <p>Solve it yourself, run it, and pick up where you stopped.</p>
        <button
          className="clay-button primary big"
          aria-label={busy ? 'Signing in...' : 'Sign in with Google'}
          disabled={busy}
          onClick={signIn}
        >
          <span className="google">
            <GoogleIcon />
          </span>
          <span>
            {busy ? 'Signing in...' : <>Sign in<span className="roomy"> with Google</span></>}
          </span>
        </button>
        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}
        <p className="policy-links">
          <a href="/privacy">Privacy policy</a>
          <a href="/contact">Contact</a>
        </p>
      </section>
      <LoginScene />
    </main>
  )
}
