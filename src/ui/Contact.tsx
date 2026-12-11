import { useState, type FormEvent } from 'react'
import { CONTACT_KEY } from '../contactKey'
import { sendMessage } from './sendMessage'
import { Logo } from './Logo'

export function Contact() {
  const [state, setState] = useState<'ready' | 'sending' | 'sent'>('ready')
  const [error, setError] = useState('')

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    const message = { name: text('name'), email: text('email'), message: text('message') }
    if (!message.name || !message.message) {
      setError('Fill in your name and question.')
      return
    }
    setError('')
    setState('sending')
    try {
      // People cannot see this box, so only a bot ticks it.
      if (!form.get('website')) await sendMessage(CONTACT_KEY, message)
      setState('sent')
    } catch {
      setError('Could not send your question. Check your connection and try again.')
      setState('ready')
    }
  }

  return (
    <main className="policy contact clay">
      <a href="/" className="policy-home" aria-label="codiee">
        <Logo />
      </a>
      <h1>Contact</h1>
      {!CONTACT_KEY ? (
        <p>The contact form is not set up yet.</p>
      ) : state === 'sent' ? (
        <>
          <p role="status">Question sent. The reply will come to your email.</p>
          <button className="clay-button" onClick={() => setState('ready')}>
            Ask another question
          </button>
        </>
      ) : (
        <form className="field" onSubmit={send}>
          <label htmlFor="name">Your name</label>
          <input id="name" name="name" autoComplete="name" required maxLength={100} />
          <label htmlFor="email">Your email</label>
          <input id="email" name="email" type="email" autoComplete="email" required maxLength={200} />
          <label htmlFor="message">Your question</label>
          <textarea id="message" name="message" rows={6} required maxLength={5000} />
          <input className="trap" type="checkbox" name="website" tabIndex={-1} aria-hidden="true" />
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
          <button className="clay-button primary" disabled={state === 'sending'}>
            {state === 'sending' ? 'Sending...' : 'Send question'}
          </button>
          <small>
            Sent by email using Web3Forms. See the <a href="/privacy">privacy policy</a>.
          </small>
        </form>
      )}
    </main>
  )
}
