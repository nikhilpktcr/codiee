import type { ToFrame } from './protocol'
import { createRunClient, type RunClient, type RunEvents } from './runClient'

const mkEvents = () => ({
  onStatus: vi.fn<RunEvents['onStatus']>(),
  onOutput: vi.fn<RunEvents['onOutput']>(),
  onEnd: vi.fn<RunEvents['onEnd']>(),
})
const post = vi.fn<(m: ToFrame) => void>()
const load = vi.fn<() => Promise<Record<string, ArrayBuffer>>>()
let c: RunClient
let ev: ReturnType<typeof mkEvents>

const id = () => {
  const m = post.mock.calls.map(([x]) => x).findLast((x) => x.type === 'run')
  return m?.type === 'run' ? m.runId : ''
}

beforeEach(() => {
  vi.useFakeTimers()
  post.mockReset()
  load.mockReset()
  ev = mkEvents()
  c = createRunClient({ post, loadPyodideAssets: load })
})
afterEach(() => vi.useRealTimers())

describe('before the frame is ready', () => {
  test('a run is held', () => {
    c.run('js', 'x', ev)
    expect(post).not.toHaveBeenCalled()
    c.receive({ type: 'ready' })
    expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'run', code: 'x', language: 'js' }))
  })
  test('a stopped run is not started later', () => {
    c.run('js', 'x', ev)
    c.stop()
    c.receive({ type: 'ready' })
    expect(post).not.toHaveBeenCalled()
    expect(ev.onEnd).toHaveBeenCalledWith({ kind: 'stopped' })
  })
})

describe('once running', () => {
  beforeEach(() => {
    c.receive({ type: 'ready' })
    c.run('js', 'x', ev)
  })
  const started = () => c.receive({ type: 'status', runId: id(), status: 'started' })

  test('reports status', () => {
    c.receive({ type: 'status', runId: id(), status: 'loading-python' })
    started()
    expect(ev.onStatus.mock.calls).toEqual([['loading-python'], ['running']])
  })
  test('the limit starts at started, not at run', () => {
    vi.advanceTimersByTime(60_000)
    expect(ev.onEnd).not.toHaveBeenCalled()
    started()
    vi.advanceTimersByTime(9_999)
    expect(ev.onEnd).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(ev.onEnd).toHaveBeenCalledWith({ kind: 'timeout' })
    expect(post).toHaveBeenLastCalledWith({ type: 'stop', runId: id() })
  })
  test('forged started messages cannot extend the limit', () => {
    started()
    vi.advanceTimersByTime(9_000)
    started()
    vi.advanceTimersByTime(1_000)
    expect(ev.onEnd).toHaveBeenCalledWith({ kind: 'timeout' })
  })
  test('finishes', () => {
    c.receive({ type: 'done', runId: id(), durationMs: 5 })
    expect(ev.onEnd).toHaveBeenCalledWith({ kind: 'finished', durationMs: 5 })
  })
  test('finishes with an error', () => {
    c.receive({ type: 'done', runId: id(), durationMs: 5, error: { message: 'x', line: 2 } })
    expect(ev.onEnd).toHaveBeenCalledWith({ kind: 'error', error: { message: 'x', line: 2 } })
  })
  test('output after done is delivered, and the limit then stops silently', () => {
    started()
    c.receive({ type: 'done', runId: id(), durationMs: 5 })
    c.receive({ type: 'output', runId: id(), lines: [{ stream: 'stdout', text: 'late' }] })
    expect(ev.onOutput).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(10_000)
    expect(post).toHaveBeenLastCalledWith({ type: 'stop', runId: id() })
    expect(ev.onEnd).toHaveBeenCalledTimes(1)
  })
  test('stop ends once and ignores later messages', () => {
    const r = id()
    c.stop()
    c.receive({ type: 'done', runId: r, durationMs: 1 })
    c.receive({ type: 'output', runId: r, lines: [] })
    expect(ev.onEnd.mock.calls).toEqual([[{ kind: 'stopped' }]])
    expect(ev.onOutput).not.toHaveBeenCalled()
  })
  test('a replaced run ends as stopped, and its messages are ignored', () => {
    const old = id()
    const ev2 = mkEvents()
    c.run('js', 'y', ev2)
    expect(ev.onEnd).toHaveBeenCalledWith({ kind: 'stopped' })
    c.receive({ type: 'output', runId: old, lines: [] })
    expect(ev.onOutput).not.toHaveBeenCalled()
    expect(ev2.onOutput).not.toHaveBeenCalled()
  })
  test("an earlier run's limit does not stop the next run", () => {
    started()
    c.receive({ type: 'done', runId: id(), durationMs: 1 })
    const ev2 = mkEvents()
    c.run('js', 'y', ev2)
    vi.advanceTimersByTime(20_000)
    expect(ev2.onEnd).not.toHaveBeenCalled()
  })
  test('sends Python files to the frame', async () => {
    const files = { a: new ArrayBuffer(1) }
    load.mockResolvedValueOnce(files)
    c.receive({ type: 'need-pyodide' })
    await vi.advanceTimersByTimeAsync(0)
    expect(post).toHaveBeenLastCalledWith({ type: 'pyodide-assets', files })
  })
  test('a failed Python download is reported to the frame', async () => {
    load.mockRejectedValueOnce(new Error('x'))
    c.receive({ type: 'need-pyodide' })
    await vi.advanceTimersByTimeAsync(0)
    expect(post).toHaveBeenLastCalledWith({
      type: 'pyodide-failed',
      message: 'Could not download Python. Check your connection and run again.',
    })
  })
  test('malformed messages are ignored', () => {
    expect(() => c.receive({ type: 'x' })).not.toThrow()
  })
})
