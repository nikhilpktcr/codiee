import { memo, useEffect, useRef } from 'react'
import type { OutputLine } from '../runners/protocol'
import type { RunOutcome } from '../runners/runClient'

export type RunStatus = 'idle' | 'loading-python' | 'running'

function describe(outcome: RunOutcome): string {
  switch (outcome.kind) {
    case 'finished':
      return `Finished in ${Math.round(outcome.durationMs)} ms`
    case 'stopped':
      return 'Stopped'
    case 'timeout':
      return 'Stopped after 10 seconds'
    case 'error': {
      const { line, message } = outcome.error
      return line ? `Line ${line}: ${message}` : message
    }
  }
}

// Memoized: thousands of lines must not render again on every keystroke in the editor.
export const OutputPane = memo(function OutputPane(p: {
  lines: OutputLine[]
  status: RunStatus
  outcome: RunOutcome | null
  onClear(): void
  /** Given only where the toolbar's Stop button cannot be seen. */
  onStop?(): void
  /** Given only while the file that ran is open. */
  onGoToLine?(line: number): void
}) {
  const end = useRef<HTMLDivElement>(null)
  const errorLine = p.outcome?.kind === 'error' ? p.outcome.error.line : undefined

  useEffect(() => {
    // No implicit return: newer browsers return a promise here, which React rejects.
    end.current?.scrollIntoView?.({ block: 'nearest' })
  }, [p.lines, p.outcome])

  return (
    <section className="clay output" aria-label="Output">
      <header>
        <h2>Output</h2>
        {p.onStop && p.status !== 'idle' ? (
          <button className="clay-button small danger" onClick={p.onStop}>
            Stop
          </button>
        ) : (
          <button className="clay-button small" onClick={p.onClear}>
            Clear
          </button>
        )}
      </header>
      {/* Focusable, so Ctrl+A here does not select the code. */}
      <div className="output-body" tabIndex={0}>
        {p.lines.map((line, i) => (
          <div key={i} className={line.stream}>
            {line.text || ' '}
          </div>
        ))}
        {p.status === 'loading-python' && <p className="outcome">Loading Python...</p>}
        {p.status === 'running' && <p className="outcome">Running...</p>}
        {p.outcome && <p className={`outcome ${p.outcome.kind}`}>{describe(p.outcome)}</p>}
        {errorLine !== undefined && p.onGoToLine && (
          <button className="clay-button small" onClick={() => p.onGoToLine?.(errorLine)}>
            Go to line {errorLine}
          </button>
        )}
        {!p.lines.length && !p.outcome && p.status === 'idle' && (
          <p className="outcome">Run your code to see its output here.</p>
        )}
        <div ref={end} />
      </div>
    </section>
  )
})
