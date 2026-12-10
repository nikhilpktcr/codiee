import type { OutputLine, RunError } from '../runners/protocol'

/** Messages from a language worker to the frame. */
export type FromWorker =
  | { type: 'started' }
  | { type: 'output'; lines: OutputLine[] }
  | { type: 'done'; durationMs: number; error?: RunError; fatal?: boolean }
