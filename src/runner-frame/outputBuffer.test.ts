import type { OutputLine } from '../runners/protocol'
import { createOutputBuffer } from './outputBuffer'

const line = (text: string): OutputLine => ({ stream: 'stdout', text })
let out: OutputLine[][]
let now: number
const make = () => createOutputBuffer((l) => out.push(l), () => now)

beforeEach(() => {
  vi.useFakeTimers()
  out = []
  now = 1000
})
afterEach(() => vi.useRealTimers())

/** A buffer past its first 200 lines, which are sent at once. */
const makeBusy = () => {
  const b = make()
  for (let i = 0; i < 200; i++) b.push(line('x'))
  out = []
  return b
}

test('sends the first lines at once, so they survive a loop that never prints again', () => {
  make().push(line('a'))
  expect(out).toEqual([[line('a')]])
})
test('emits on reaching the limit', () => {
  const b = make()
  for (let i = 0; i < 5001; i++) b.push(line('x'))
  expect(out.flat()).toHaveLength(5001)
})
test('groups quick pushes', () => {
  const b = makeBusy()
  b.push(line('a'))
  b.push(line('b'))
  expect(out).toEqual([])
  b.flush()
  expect(out).toEqual([[line('a'), line('b')]])
})
test('emits during a busy loop, without timers', () => {
  const b = makeBusy()
  b.push(line('a'))
  now += 50
  b.push(line('b'))
  expect(out).toEqual([[line('a'), line('b')]])
})
test('emits by timer when nothing else is printed', () => {
  makeBusy().push(line('a'))
  vi.advanceTimersByTime(50)
  expect(out).toEqual([[line('a')]])
})
test('flushing nothing emits nothing', () => {
  make().flush()
  expect(out).toEqual([])
})
test('stops at 5,000 lines', () => {
  const b = make()
  for (let i = 0; i < 6000; i++) b.push(line('x'))
  b.flush()
  const all = out.flat()
  expect(all).toHaveLength(5001)
  expect(all.at(-1)).toEqual({ stream: 'stderr', text: 'Output limit reached (5,000 lines).' })
})
test('newlines inside one push count as lines', () => {
  const b = make()
  b.push(line('x\n'.repeat(6000)))
  b.flush()
  expect(out.flat()).toHaveLength(5001)
})

test('stops at a million characters', () => {
  const b = make()
  for (let i = 0; i < 200; i++) b.push(line('x'.repeat(10_000)))
  b.flush()
  const all = out.flat()
  expect(all.length).toBeLessThanOrEqual(101)
  expect(all.at(-1)).toEqual({ stream: 'stderr', text: 'Output limit reached (1 million characters).' })
})
