import type { FromFrame, ToFrame } from '../runners/protocol'
import type { Language } from '../types'
import JsWorker from './jsWorker?worker&inline'
import type { FromWorker } from './worker'

interface FrameRunner {
  run(runId: string, code: string): void
  stop(): void
}

const send = (msg: FromFrame) => window.parent.postMessage(msg, '*')

/** Passes a worker's messages to the app, stamped with the run they belong to. */
function relay(worker: Worker, runId: string) {
  worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
    if (data.type === 'started') send({ type: 'status', runId, status: 'started' })
    else if (data.type === 'output') send({ type: 'output', runId, lines: data.lines })
    else if (data.type === 'done')
      send({ type: 'done', runId, durationMs: data.durationMs, error: data.error })
  }
  worker.onerror = (e) =>
    send({ type: 'done', runId, durationMs: 0, error: { message: e.message || 'The runner failed to start.' } })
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

const js = createJsRunner()
const runners: Partial<Record<Language, FrameRunner>> = { js, ts: js }
let current: { runId: string; runner: FrameRunner } | undefined

window.addEventListener('message', ({ data, source }: MessageEvent<ToFrame>) => {
  if (source !== window.parent) return
  if (data.type === 'run') {
    const runner = runners[data.language]
    if (!runner) return
    if (current && current.runner !== runner) current.runner.stop()
    current = { runId: data.runId, runner }
    runner.run(data.runId, data.code)
  } else if (data.type === 'stop' && data.runId === current?.runId) {
    current.runner.stop()
    current = undefined
  }
})

send({ type: 'ready' })
