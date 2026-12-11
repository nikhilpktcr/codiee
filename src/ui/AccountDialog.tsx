import { useEffect, useState } from 'react'
import type { Storage } from '../storage/storage'
import { Dialog } from './Dialog'
import { normalizePhone } from './phone'

export interface Account {
  name: string
  email: string | null
  photo: string | null
  /** Asks the person to sign in again, which deleting an account requires. */
  confirmIdentity(): Promise<void>
  /** Deletes the sign-in account itself, after its data is gone. */
  remove(): Promise<void>
}

export function AccountDialog(p: {
  account: Account
  storage: Storage
  /** Deletes everything. Rejects with a message to show. */
  onDelete(): Promise<void>
  onClose(): void
}) {
  const [deleting, setDeleting] = useState<'no' | 'asking' | 'busy'>('no')
  const close = () => {
    if (deleting !== 'busy') p.onClose()
  }

  if (deleting !== 'no')
    return (
      <Dialog title="Delete your account?" onClose={close}>
        <DeleteForm
          busy={deleting === 'busy'}
          onCancel={() => setDeleting('no')}
          onDelete={async () => {
            setDeleting('busy')
            try {
              await p.onDelete()
            } catch (e) {
              setDeleting('asking')
              throw e
            }
          }}
        />
      </Dialog>
    )

  return (
    <Dialog title="Account" onClose={close}>
      <p className="account-name">
        {p.account.name}
        {p.account.email && <small>{p.account.email}</small>}
      </p>
      <PhoneForm storage={p.storage} />
      <p className="policy-links">
        <a href="/privacy" target="_blank" rel="noreferrer">
          Privacy policy
        </a>
        <a href="/contact" target="_blank" rel="noreferrer">
          Contact
        </a>
      </p>
      <div className="dialog-actions spread">
        <button className="clay-button danger" onClick={() => setDeleting('asking')}>
          Delete account
        </button>
        <button className="clay-button" onClick={close}>
          Close
        </button>
      </div>
    </Dialog>
  )
}

function PhoneForm({ storage }: { storage: Storage }) {
  const [phone, setPhone] = useState('')
  const [state, setState] = useState<'loading' | 'ready' | 'saving' | 'unavailable'>('loading')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')

  useEffect(() => {
    let active = true
    storage.loadPhone().then(
      (saved) => {
        if (!active) return
        setPhone(saved)
        setState('ready')
      },
      () => {
        if (!active) return
        // Editing now could overwrite a number that is not shown.
        setState('unavailable')
        setError('Could not load your phone number. Check your connection and reopen this.')
      },
    )
    return () => {
      active = false
    }
  }, [storage])

  async function save() {
    setDone('')
    const empty = !phone.trim()
    const number = empty ? null : normalizePhone(phone)
    if (!empty && !number) {
      setError('Include your country code, such as +91 98765 43210.')
      return
    }
    setError('')
    setState('saving')
    try {
      await storage.savePhone(number)
      setPhone(number ?? '')
      setDone(number ? 'Phone number saved.' : 'Phone number removed.')
    } catch {
      setError('Could not save your phone number. Try again.')
    } finally {
      setState('ready')
    }
  }

  return (
    <form
      className="field"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <label htmlFor="phone">Phone number (optional)</label>
      <input
        id="phone"
        type="tel"
        autoComplete="tel"
        placeholder="+91 98765 43210"
        value={phone}
        disabled={state !== 'ready'}
        aria-describedby="phone-note"
        onChange={(e) => {
          setPhone(e.target.value)
          setError('')
          setDone('')
        }}
      />
      <small id="phone-note">Used only to contact you about codiee. Leave it empty to remove it.</small>
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      {done && <p role="status">{done}</p>}
      <button className="clay-button" disabled={state !== 'ready'}>
        Save phone number
      </button>
    </form>
  )
}

function DeleteForm(p: { busy: boolean; onCancel(): void; onDelete(): Promise<void> }) {
  const [typed, setTyped] = useState('')
  const [error, setError] = useState('')

  return (
    <form
      className="field"
      onSubmit={(e) => {
        e.preventDefault()
        setError('')
        p.onDelete().catch((e: Error) => setError(e.message))
      }}
    >
      <p>
        This deletes your account, all your files and folders, and your phone number. It cannot be
        undone. Google will ask you to sign in once more.
      </p>
      <label htmlFor="confirm-delete">Type delete to confirm</label>
      <input
        id="confirm-delete"
        autoComplete="off"
        autoCapitalize="none"
        value={typed}
        disabled={p.busy}
        onChange={(e) => setTyped(e.target.value)}
      />
      {error && (
        <p className="error-text" role="alert">
          {error}
        </p>
      )}
      <div className="dialog-actions">
        <button type="button" className="clay-button" disabled={p.busy} onClick={p.onCancel}>
          Cancel
        </button>
        <button
          className="clay-button danger"
          disabled={p.busy || typed.trim().toLowerCase() !== 'delete'}
        >
          {p.busy ? 'Deleting...' : 'Delete everything'}
        </button>
      </div>
    </form>
  )
}
