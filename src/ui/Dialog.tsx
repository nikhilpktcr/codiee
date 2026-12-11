import { useEffect, type ReactNode } from 'react'

export function Dialog(p: { title: string; onClose(): void; children: ReactNode }) {
  const { onClose } = p
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="backdrop" onClick={onClose}>
      <div
        className="clay dialog"
        role="dialog"
        aria-modal="true"
        aria-label={p.title}
        onClick={(e) => e.stopPropagation()}
      >
        <h2>{p.title}</h2>
        {p.children}
      </div>
    </div>
  )
}
