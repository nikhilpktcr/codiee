import { Dialog } from './Dialog'

export function ConfirmDialog(p: {
  title: string
  message: string
  confirmLabel: string
  onConfirm(): void
  onClose(): void
}) {
  return (
    <Dialog title={p.title} onClose={p.onClose}>
      <p>{p.message}</p>
      <div className="dialog-actions">
        <button className="clay-button" onClick={p.onClose} autoFocus>
          Cancel
        </button>
        <button className="clay-button danger" onClick={p.onConfirm}>
          {p.confirmLabel}
        </button>
      </div>
    </Dialog>
  )
}
