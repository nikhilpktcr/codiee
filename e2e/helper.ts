import type { Page } from '@playwright/test'
import type { FromFrame, OutputLine, RunError } from '../src/runners/protocol'

export interface Result {
  lines: OutputLine[]
  text: string
  error?: RunError
  statuses: string[]
}

declare global {
  interface Window {
    runner: {
      frame: HTMLIFrameElement
      messages: FromFrame[]
      post(msg: unknown): void
    }
  }
}

/** Adds the sandboxed frame to the page. `pyodide` decides how requests for Python are answered. */
export async function openRunner(page: Page, pyodide: 'real' | 'fail' = 'real') {
  await page.goto('/')
  await page.evaluate(async (mode) => {
    const names = ['pyodide.js', 'pyodide.asm.js', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']
    const frame = document.createElement('iframe')
    frame.setAttribute('sandbox', 'allow-scripts')
    frame.src = '/runner.html'
    const r = (window.runner = {
      frame,
      messages: [] as FromFrame[],
      post: (msg: unknown) => frame.contentWindow!.postMessage(msg, '*'),
    })
    await new Promise<void>((resolve) => {
      window.addEventListener('message', async (e) => {
        if (e.source !== frame.contentWindow) return
        r.messages.push(e.data)
        if (e.data.type === 'ready') resolve()
        if (e.data.type === 'need-pyodide') {
          if (mode === 'fail') return r.post({ type: 'pyodide-failed', message: 'no download' })
          const entries = await Promise.all(
            names.map(async (n) => [n, await (await fetch('/pyodide/0.27.7/' + n)).arrayBuffer()]),
          )
          r.post({ type: 'pyodide-assets', files: Object.fromEntries(entries) })
        }
      })
      document.body.append(frame)
    })
  }, pyodide)
}

let nextId = 0

export async function start(page: Page, language: string, code: string): Promise<string> {
  const runId = `run${nextId++}`
  await page.evaluate((m) => window.runner.post(m), { type: 'run', runId, language, code })
  return runId
}

export async function result(page: Page, runId: string): Promise<Result> {
  const messages = (await page.evaluate(() => window.runner.messages)).filter(
    (m) => 'runId' in m && m.runId === runId,
  )
  const lines = messages.flatMap((m) => (m.type === 'output' ? m.lines : []))
  const done = messages.find((m) => m.type === 'done')
  return {
    lines,
    text: lines.map((l) => l.text).join('\n'),
    error: done?.error,
    statuses: messages.flatMap((m) => (m.type === 'status' ? [m.status] : [])),
  }
}

export async function waitForDone(page: Page, runId: string) {
  await page.waitForFunction(
    (id) => window.runner.messages.some((m) => m.type === 'done' && m.runId === id),
    runId,
  )
}

export async function run(page: Page, language: string, code: string): Promise<Result> {
  const runId = await start(page, language, code)
  await waitForDone(page, runId)
  return result(page, runId)
}

export const stop = (page: Page, runId: string) =>
  page.evaluate((m) => window.runner.post(m), { type: 'stop', runId })
