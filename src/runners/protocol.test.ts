import { parseFromFrame } from './protocol'

test.each([
  { type: 'ready' },
  { type: 'need-pyodide' },
  { type: 'status', runId: '1', status: 'started' },
  { type: 'output', runId: '1', lines: [{ stream: 'stderr', text: 'a' }] },
  { type: 'done', runId: '1', durationMs: 2 },
  { type: 'done', runId: '1', durationMs: 2, error: { message: 'x', line: 3 } },
])('accepts %j', (m) => expect(parseFromFrame(m)).toEqual(m))

test.each([
  null,
  'ready',
  { type: 'nope' },
  { type: 'status', runId: '1', status: 'x' },
  { type: 'output', runId: '1', lines: [{ stream: 'stdout', text: 5 }] },
  { type: 'output', runId: '1', lines: 'x' },
  { type: 'done', runId: 1, durationMs: 2 },
  { type: 'done', runId: '1', durationMs: 2, error: { message: {} } },
  { type: 'done', runId: '1', durationMs: 2, error: { message: 'x', line: 'y' } },
])('rejects %j', (m) => expect(parseFromFrame(m)).toBeNull())
