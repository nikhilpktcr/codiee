import type { Language } from '../types'
import { parseFromFrame, type OutputLine, type RunError, type ToFrame } from './protocol'

export type RunOutcome =
  | { kind: 'finished'; durationMs: number }
  | { kind: 'error'; error: RunError }
  | { kind: 'stopped' }
  | { kind: 'timeout' }

export interface RunEvents {
  onStatus(status: 'loading-python' | 'running'): void
  onOutput(lines: OutputLine[]): void
  /** Called exactly once per run. Output may still follow, from timers. */
  onEnd(outcome: RunOutcome): void
}

export interface RunClient {
  run(language: Language, code: string, events: RunEvents): void
  stop(): void
  receive(data: unknown): void
}

interface Run {
  id: string
  language: Language
  code: string
  events: RunEvents
  sent: boolean
  ended: boolean
  timer?: ReturnType<typeof setTimeout>
}

/** The app's side of a run: starts it, enforces the time limit, and reports what happens. */
export function createRunClient(opts: {
  post(msg: ToFrame): void
  loadPyodideAssets(): Promise<Record<string, ArrayBuffer>>
  timeoutMs?: number
}): RunClient {
  const { post, loadPyodideAssets, timeoutMs = 10_000 } = opts
  let ready = false
  let current: Run | undefined

  function end(run: Run, outcome: RunOutcome) {
    if (run.ended) return
    run.ended = true
    run.events.onEnd(outcome)
  }

  function close(run: Run, outcome: RunOutcome) {
    clearTimeout(run.timer)
    current = undefined
    if (run.sent) post({ type: 'stop', runId: run.id })
    end(run, outcome)
  }

  function begin(run: Run) {
    run.sent = true
    post({ type: 'run', runId: run.id, language: run.language, code: run.code })
  }

  return {
    run(language, code, events) {
      if (current) close(current, { kind: 'stopped' })
      current = { id: crypto.randomUUID(), language, code, events, sent: false, ended: false }
      if (ready) begin(current)
    },

    stop() {
      if (current) close(current, { kind: 'stopped' })
    },

    receive(data) {
      const msg = parseFromFrame(data)
      if (!msg) return
      if (msg.type === 'ready') {
        ready = true
        if (current && !current.sent) begin(current)
        return
      }
      if (msg.type === 'need-pyodide') {
        loadPyodideAssets().then(
          (files) => post({ type: 'pyodide-assets', files }),
          () =>
            post({
              type: 'pyodide-failed',
              message: 'Could not download Python. Check your connection and run again.',
            }),
        )
        return
      }
      const run = current
      if (!run || msg.runId !== run.id) return
      if (msg.type === 'status') {
        if (msg.status === 'started') {
          run.timer ??= setTimeout(() => close(run, { kind: 'timeout' }), timeoutMs)
          run.events.onStatus('running')
        } else run.events.onStatus('loading-python')
      } else if (msg.type === 'output') run.events.onOutput(msg.lines)
      else
        end(
          run,
          msg.error
            ? { kind: 'error', error: msg.error }
            : { kind: 'finished', durationMs: msg.durationMs },
        )
    },
  }
}
