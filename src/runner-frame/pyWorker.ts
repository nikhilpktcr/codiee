import type { RunError } from '../runners/protocol'
import { createOutputBuffer } from './outputBuffer'
import { shorten } from './format'
import type { FromWorker } from './worker'

export type ToPyWorker =
  | { type: 'load'; files: Record<string, ArrayBuffer> }
  | { type: 'run'; code: string }

interface PyProxy {
  set(key: string, value: unknown): void
  destroy(): void
}
interface Pyodide {
  globals: { get(name: string): () => PyProxy }
  runPython(code: string): unknown
  runPythonAsync(code: string, opts: { globals: PyProxy; filename: string }): Promise<unknown>
  setStdout(opts: { write(bytes: Uint8Array): number; isatty: boolean }): void
  setStderr(opts: { write(bytes: Uint8Array): number; isatty: boolean }): void
}

const send = self.postMessage.bind(self) as (msg: FromWorker) => void

// The sandbox has no network, so Pyodide's own downloads are answered from memory.
async function load(files: Record<string, ArrayBuffer>): Promise<Pyodide> {
  const indexURL = 'https://pyodide.invalid/'
  self.fetch = async (input) => {
    const name = String(input instanceof Request ? input.url : input).split('/').pop()!
    const type = name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'
    return new Response(files[name], { headers: { 'Content-Type': type } })
  }
  const run = (name: string) => (0, eval)(new TextDecoder().decode(files[name]))
  run('pyodide.asm.js') // Already defined, so Pyodide does not try to import it.
  run('pyodide.js')
  const loadPyodide = (self as unknown as { loadPyodide(o: object): Promise<Pyodide> }).loadPyodide
  const py = await loadPyodide({ indexURL })
  py.runPython(`
import builtins
def _no_input(*args):
    raise RuntimeError("input() is not supported. Put test values in the code.")
builtins.input = _no_input
del builtins, _no_input
`)
  return py
}

function describe(e: unknown): RunError {
  const lines = String(e instanceof Error ? e.message : e).trimEnd().split('\n')
  const isUser = (l: string) => /^\s*File "main\.py", line \d+/.test(l)
  const first = lines.findIndex(isUser)
  if (first < 0) return { message: shorten(lines.join('\n')) }
  const last = lines.filter(isUser).pop()!
  return {
    message: shorten(['Traceback (most recent call last):', ...lines.slice(first)].join('\n')),
    line: Number(/line (\d+)/.exec(last)![1]),
  }
}

/** Turns raw bytes into lines, keeping a last line that has no newline. */
function lineWriter(onLine: (text: string) => void) {
  const decoder = new TextDecoder()
  let rest = ''
  return {
    write(bytes: Uint8Array) {
      const lines = (rest + decoder.decode(bytes, { stream: true })).split('\n')
      rest = lines.pop()!
      lines.forEach((l) => onLine(shorten(l)))
      return bytes.length
    },
    end() {
      if (rest) onLine(shorten(rest))
      rest = ''
    },
  }
}

let ready: Promise<Pyodide>

async function run(code: string) {
  const py = await ready
  // A new buffer for each run, so each gets the full output allowance.
  const output = createOutputBuffer((lines) => send({ type: 'output', lines }))
  const stdout = lineWriter((text) => output.push({ stream: 'stdout', text }))
  const stderr = lineWriter((text) => output.push({ stream: 'stderr', text }))
  py.setStdout({ write: stdout.write, isatty: true })
  py.setStderr({ write: stderr.write, isatty: true })

  const globals = py.globals.get('dict')()
  globals.set('__name__', '__main__')
  let error: RunError | undefined
  send({ type: 'started' })
  const start = performance.now()
  try {
    await py.runPythonAsync(code, { globals, filename: 'main.py' })
  } catch (e) {
    error = describe(e)
  }
  const durationMs = performance.now() - start
  try {
    py.runPython('import sys; sys.stdout.flush(); sys.stderr.flush()')
    globals.destroy()
  } catch (e) {
    error ??= describe(e)
  }
  stdout.end()
  stderr.end()
  output.flush()
  send({ type: 'done', durationMs, error })
}

self.onmessage = ({ data }: MessageEvent<ToPyWorker>) => {
  if (data.type === 'load') ready = load(data.files)
  else run(data.code).catch((e) => send({ type: 'done', durationMs: 0, error: describe(e) }))
}
