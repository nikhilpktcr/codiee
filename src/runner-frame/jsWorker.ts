import type { RunError } from '../runners/protocol'
import { transform } from 'sucrase'
import { formatValue, shorten } from './format'
import { createOutputBuffer } from './outputBuffer'
import type { FromWorker } from './worker'

const send = self.postMessage.bind(self) as (msg: FromWorker) => void
const output = createOutputBuffer((lines) => send({ type: 'output', lines }))

// The function constructor puts two lines before the user's code.
const WRAPPER_LINES = 2
const AsyncFunction = (async () => {}).constructor as new (body: string) => () => Promise<void>

const print =
  (stream: 'stdout' | 'stderr') =>
  (...args: unknown[]) =>
    output.push({ stream, text: shorten(args.map(formatValue).join(' ')) })

Object.assign(self.console, {
  log: print('stdout'),
  info: print('stdout'),
  debug: print('stdout'),
  table: print('stdout'),
  dir: print('stdout'),
  warn: print('stderr'),
  error: print('stderr'),
})

function describe(e: unknown): RunError {
  const message = e instanceof Error ? formatValue(e) : `Uncaught ${formatValue(e)}`
  const loc = (e as { loc?: { line?: number } } | null)?.loc?.line
  if (typeof loc === 'number') return { message, line: loc }
  const stack = e instanceof Error ? /user\.js:(\d+)/.exec(e.stack ?? '') : null
  return stack ? { message, line: Number(stack[1]) - WRAPPER_LINES } : { message }
}

// Errors from timers and promises, possibly after the run has ended.
function late(event: Event, e: unknown) {
  event.preventDefault()
  const { message, line } = describe(e)
  output.push({ stream: 'stderr', text: line ? `Line ${line}: ${message}` : message })
}
self.addEventListener('error', (e) => late(e, e.error))
self.addEventListener('unhandledrejection', (e) => late(e, e.reason))

self.onmessage = async ({ data: code }: MessageEvent<string>) => {
  let start = performance.now()
  let error: RunError | undefined
  try {
    const js = transform(code, { transforms: ['typescript'], disableESTransforms: true }).code
    const run = new AsyncFunction(`${js}\n//# sourceURL=user.js`)
    start = performance.now()
    await run()
  } catch (e) {
    error = describe(e)
  }
  const durationMs = performance.now() - start
  output.flush()
  send({ type: 'done', durationMs, error })
}

