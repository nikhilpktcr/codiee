import type { FromFrame, ToFrame } from '../runners/protocol'
import type { Language } from '../types'
import JsWorker from './jsWorker?worker&inline'
import type { ToPyWorker } from './pyWorker'
import PyWorker from './pyWorker?worker&inline'
import type { FromWorker } from './worker'

interface FrameRunner {
  run(runId: string, code: string): void
  stop(): void
}

const send = (msg: FromFrame) => window.parent.postMessage(msg, '*')

/** Passes a worker's messages to the app, stamped with the run they belong to. */
function relay(worker: Worker, runId: string, onDone?: () => void, onCrash?: () => void) {
  worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
    if (data.type === 'started') send({ type: 'status', runId, status: 'started' })
    else if (data.type === 'output') send({ type: 'output', runId, lines: data.lines })
    else if (data.type === 'done') {
      if (data.fatal) onCrash?.()
      else onDone?.()
      send({ type: 'done', runId, durationMs: data.durationMs, error: data.error })
    }
  }
  worker.onerror = (e) => {
    onCrash?.()
    const message = e.message || 'The runner failed to start.'
    send({ type: 'done', runId, durationMs: 0, error: { message } })
  }
}

// The worker outlives its run so timers can still print, until the next run or a stop.
function createJsRunner(): FrameRunner {
  let worker: Worker | undefined
  return {
    run(runId, code) {
      worker?.terminate()
      worker = new JsWorker()
      relay(worker, runId)
      send({ type: 'status', runId, status: 'started' })
      worker.postMessage(code)
    },
    stop() {
      worker?.terminate()
      worker = undefined
    },
  }
}

/** Keeps its worker between runs, because loading Python is slow. */
function createPyRunner() {
  let files: Record<string, ArrayBuffer> | undefined
  let worker: Worker | undefined
  let busy = false
  let waiting: { runId: string; code: string } | undefined

  function reset() {
    worker?.terminate()
    worker = undefined
    busy = false
    waiting = undefined
  }

  function launch(runId: string, code: string) {
    const isNew = !worker
    worker ??= new PyWorker()
    const target = worker
    const post = (msg: ToPyWorker) => target.postMessage(msg)
    relay(target, runId, () => (busy = false), reset)
    if (isNew) post({ type: 'load', files: files! })
    busy = true
    post({ type: 'run', code })
  }

  return {
    run(runId: string, code: string) {
      if (busy) reset()
      if (!worker) send({ type: 'status', runId, status: 'loading-python' })
      if (files) return launch(runId, code)
      const alreadyAsked = waiting
      waiting = { runId, code }
      if (!alreadyAsked) send({ type: 'need-pyodide' })
    },
    stop() {
      // An idle worker is safe to keep.
      if (busy || waiting) reset()
    },
    provide(downloaded: Record<string, ArrayBuffer>) {
      files = downloaded
      if (!waiting) return
      const { runId, code } = waiting
      waiting = undefined
      launch(runId, code)
    },
    fail(message: string) {
      if (!waiting) return
      send({ type: 'done', runId: waiting.runId, durationMs: 0, error: { message } })
      waiting = undefined
    },
  }
}

const js = createJsRunner()
const py = createPyRunner()
const runners: Record<Language, FrameRunner> = { js, ts: js, py }
let current: { runId: string; runner: FrameRunner } | undefined

window.addEventListener('message', ({ data, source }: MessageEvent<ToFrame>) => {
  if (source !== window.parent) return
  if (data.type === 'run') {
    const runner = runners[data.language]
    if (current && current.runner !== runner) current.runner.stop()
    current = { runId: data.runId, runner }
    runner.run(data.runId, data.code)
  } else if (data.type === 'stop' && data.runId === current?.runId) {
    current.runner.stop()
    current = undefined
  } else if (data.type === 'pyodide-assets') {
    py.provide(data.files)
  } else if (data.type === 'pyodide-failed') {
    py.fail(data.message)
  }
})

send({ type: 'ready' })
