import { useState } from 'react'
import { GoogleIcon } from './icons'
import { Laptop } from './Laptop'
import { Notice } from './Notice'

const CANCELLED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request']

/** The name as an array, with two pointers finding its repeated letter. */
function Wordmark() {
  return (
    <h1 className="wordmark" aria-label="codiee">
      <span className="tiles" aria-hidden>
        {[...'codiee'].map((letter, i) => (
          <span key={i} className={i === 4 ? 'tile found-i' : i === 5 ? 'tile found-j' : 'tile'}>
            {letter}
          </span>
        ))}
      </span>
      <span className="pointers" aria-hidden>
        <span className="pointer pointer-i">i</span>
        <span className="pointer pointer-j">j</span>
      </span>
    </h1>
  )
}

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
      <Laptop />
      <Wordmark />
      <p className="tagline">Practise algorithms. Pick up where you stopped.</p>
      <button className="clay-button primary big" onClick={signIn}>
        <span className="google">
          <GoogleIcon />
        </span>
        Sign in with Google
      </button>
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
    </Notice>
  )
}
