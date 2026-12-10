import { createAutosaver, type Autosaver } from './autosave'

const save = vi.fn<(id: string, code: string) => Promise<void>>()
const onStatus = vi.fn()
let a: Autosaver

beforeEach(() => {
  vi.useFakeTimers()
  save.mockReset().mockResolvedValue(undefined)
  onStatus.mockReset()
  a = createAutosaver({ save, onStatus })
})
afterEach(() => vi.useRealTimers())

test('saves once, 1s after the last change', async () => {
  a.change('f', '1')
  vi.advanceTimersByTime(900)
  a.change('f', '2')
  vi.advanceTimersByTime(999)
  expect(save).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(save.mock.calls).toEqual([['f', '2']])
  expect(onStatus.mock.calls.flat()).toEqual(['saving', 'saved'])
})

test('keeps edits to two files separate', async () => {
  a.change('f', 'F')
  a.change('g', 'G')
  await vi.advanceTimersByTimeAsync(1000)
  expect(save.mock.calls).toEqual([
    ['f', 'F'],
    ['g', 'G'],
  ])
})

test('is saved only when every file is saved', async () => {
  save.mockReturnValueOnce(new Promise(() => {}))
  a.change('f', 'F')
  a.change('g', 'G')
  await vi.advanceTimersByTimeAsync(1000)
  expect(onStatus).not.toHaveBeenCalledWith('saved')
})

test('flush saves immediately, once', async () => {
  a.change('f', '1')
  a.flush()
  expect(save).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(2000)
  expect(save).toHaveBeenCalledTimes(1)
})

test('discarded file is never saved', async () => {
  a.change('f', '1')
  a.discard('f')
  await vi.advanceTimersByTimeAsync(2000)
  expect(save).not.toHaveBeenCalled()
  expect(a.hasUnsaved('f')).toBe(false)
})

test('a discarded file whose save then fails is not an error', async () => {
  let fail!: (e: Error) => void
  save.mockReturnValueOnce(new Promise((_, r) => (fail = r)))
  a.change('f', '1')
  a.flush()
  a.discard('f')
  fail(new Error('x'))
  await vi.advanceTimersByTimeAsync(0)
  expect(onStatus).not.toHaveBeenCalledWith('error')
})

test('failed save is retried by flush', async () => {
  save.mockRejectedValueOnce(new Error('x'))
  a.change('f', '1')
  await vi.advanceTimersByTimeAsync(1000)
  expect(onStatus.mock.lastCall?.[0]).toBe('error')
  expect(a.hasUnsaved('f')).toBe(true)
  a.flush()
  await vi.advanceTimersByTimeAsync(0)
  expect(save).toHaveBeenLastCalledWith('f', '1')
  expect(a.hasUnsaved('f')).toBe(false)
})

test('a hung save does not block the next one', () => {
  save.mockReturnValueOnce(new Promise(() => {}))
  a.change('f', '1')
  a.flush()
  a.change('f', '2')
  a.flush()
  expect(save).toHaveBeenLastCalledWith('f', '2')
})

test('an old failure does not replace newer code', async () => {
  let fail!: (e: Error) => void
  save.mockReturnValueOnce(new Promise((_, r) => (fail = r)))
  a.change('f', 'old')
  a.flush()
  a.change('f', 'new')
  fail(new Error('x'))
  await vi.advanceTimersByTimeAsync(1000)
  expect(save).toHaveBeenLastCalledWith('f', 'new')
})

test('gives back unsaved code', async () => {
  save.mockRejectedValueOnce(new Error('x'))
  a.change('f', '1')
  expect(a.unsavedCode('f')).toBe('1')
  await vi.advanceTimersByTimeAsync(1000)
  expect(a.unsavedCode('f')).toBe('1')
  a.flush()
  await vi.advanceTimersByTimeAsync(0)
  expect(a.unsavedCode('f')).toBeUndefined()
})

test('knows when a save has failed, and why', async () => {
  const error = new Error('x')
  save.mockRejectedValueOnce(error)
  a.change('f', '1')
  expect(a.hasFailed()).toBe(false)
  await vi.advanceTimersByTimeAsync(1000)
  expect(a.hasFailed()).toBe(true)
  expect(onStatus).toHaveBeenLastCalledWith('error', error)
  a.flush()
  await vi.advanceTimersByTimeAsync(0)
  expect(a.hasFailed()).toBe(false)
})
