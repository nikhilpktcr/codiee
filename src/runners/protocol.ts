import type { Language } from '../types'

export interface OutputLine {
  stream: 'stdout' | 'stderr'
  text: string
}
export interface RunError {
  message: string
  line?: number
}

/** App page to sandboxed iframe. */
export type ToFrame =
  | { type: 'run'; runId: string; language: Language; code: string }
  | { type: 'stop'; runId: string }
  | { type: 'pyodide-assets'; files: Record<string, ArrayBuffer> }
  | { type: 'pyodide-failed'; message: string }

/** Sandboxed iframe to app page. */
export type FromFrame =
  | { type: 'ready' }
  | { type: 'need-pyodide' }
  | { type: 'status'; runId: string; status: 'loading-python' | 'started' }
  | { type: 'output'; runId: string; lines: OutputLine[] }
  | { type: 'done'; runId: string; durationMs: number; error?: RunError }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

const isLine = (v: unknown) =>
  isObject(v) && (v.stream === 'stdout' || v.stream === 'stderr') && typeof v.text === 'string'

const isError = (v: unknown) =>
  v === undefined ||
  (isObject(v) &&
    typeof v.message === 'string' &&
    (v.line === undefined || typeof v.line === 'number'))

/** User code can forge messages, so the app must validate every one. Returns null when malformed. */
export function parseFromFrame(data: unknown): FromFrame | null {
  if (!isObject(data)) return null
  if (data.type === 'ready' || data.type === 'need-pyodide') return data as FromFrame
  if (typeof data.runId !== 'string') return null
  const valid =
    (data.type === 'status' && (data.status === 'loading-python' || data.status === 'started')) ||
    (data.type === 'output' && Array.isArray(data.lines) && data.lines.every(isLine)) ||
    (data.type === 'done' && typeof data.durationMs === 'number' && isError(data.error))
  return valid ? (data as FromFrame) : null
}
