import type { EditorCommand } from './EditorPane'

const SYMBOLS = ['(', ')', '[', ']', '{', '}', ':', '=', '"', "'", '<', '>', '+', '-', '*', '/', '_', ';', '#']

/** Keys that are hard to reach on a phone's keyboard. */
export function SymbolBar(p: { onCommand(command: EditorCommand): void }) {
  return (
    // Holding on to focus keeps the keyboard open.
    <div className="symbols" onPointerDown={(e) => e.preventDefault()}>
      <button onClick={() => p.onCommand({ kind: 'indent' })}>Tab</button>
      <button onClick={() => p.onCommand({ kind: 'undo' })}>Undo</button>
      {SYMBOLS.map((text) => (
        <button
          key={text}
          aria-label={`Insert ${text}`}
          onClick={() => p.onCommand({ kind: 'insert', text })}
        >
          {text}
        </button>
      ))}
    </div>
  )
}
