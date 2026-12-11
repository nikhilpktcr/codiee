import type { SaveStatus } from '../autosave/autosave'
import { PanelIcon, PlayIcon, StopIcon } from './icons'
import type { RunStatus } from './OutputPane'

const LABELS: Record<SaveStatus, string> = { saved: 'Saved', saving: 'Saving', error: 'Error' }

export function Toolbar(p: {
  path: string[]
  fileName: string
  saveStatus: SaveStatus
  online: boolean
  runStatus: RunStatus
  canRun: boolean
  filesHidden: boolean
  onToggleFiles(): void
  onRun(): void
  onStop(): void
}) {
  const offline = !p.online && p.saveStatus !== 'error'
  const filesLabel = p.filesHidden ? 'Show files' : 'Hide files'

  return (
    <header className="toolbar">
      <button
        className="clay-button square"
        aria-label={filesLabel}
        title={filesLabel}
        onClick={p.onToggleFiles}
      >
        <PanelIcon />
      </button>
      <span className="file-path" title={[...p.path, p.fileName].join(' / ')}>
        {p.path.length > 0 && <span className="folders">{p.path.join(' / ')} / </span>}
        <span className="file-name">{p.fileName}</span>
      </span>
      {p.fileName && (
        <span className={`save-status ${offline ? 'offline' : p.saveStatus}`} role="status">
          {offline ? 'Offline' : LABELS[p.saveStatus]}
        </span>
      )}
      {p.runStatus === 'idle' ? (
        <button
          className="clay-button run"
          title="Run (Ctrl+Enter)"
          disabled={!p.canRun}
          onClick={p.onRun}
        >
          <PlayIcon />
          Run
        </button>
      ) : (
        <button className="clay-button stop" onClick={p.onStop}>
          <StopIcon />
          Stop
        </button>
      )}
    </header>
  )
}
