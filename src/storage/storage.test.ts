import { toContentState } from './storage'

const s = { exists: false, fromCache: false, pendingWrites: false }

test('a file the server does not have is missing', () =>
  expect(toContentState(s)).toEqual({ state: 'missing' }))
test('a file not cached while offline is unavailable, not empty', () =>
  expect(toContentState({ ...s, fromCache: true })).toEqual({ state: 'unavailable' }))
test('an empty cached file is loaded', () =>
  expect(toContentState({ ...s, exists: true, code: '', fromCache: true })).toEqual({
    state: 'loaded',
    code: '',
    pendingWrites: false,
  }))
