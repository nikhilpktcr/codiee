import type { SaveStatus } from '../autosave/autosave'
import type { RunStatus } from './OutputPane'

const LABELS: Record<SaveStatus, string> = { saved: 'Saved', saving: 'Saving', error: 'Error' }

export function Toolbar(p: {
  fileName: string
  saveStatus: SaveStatus
  online: boolean
  runStatus: RunStatus
  canRun: boolean
  onRun(): void
  onStop(): void
}) {
  return (
    <header className="toolbar">
      <span className="file-name">{p.fileName}</span>
      <span className="save-status" role="status">
        {p.online || p.saveStatus === 'error' ? LABELS[p.saveStatus] : 'Offline'}
      </span>
      <button className="primary" title="Ctrl+Enter" disabled={!p.canRun} onClick={p.onRun}>
        Run
      </button>
      <button disabled={p.runStatus === 'idle'} onClick={p.onStop}>
        Stop
      </button>
    </header>
  )
}
