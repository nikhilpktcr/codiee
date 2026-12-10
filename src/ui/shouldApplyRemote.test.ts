import { shouldApplyRemote } from './shouldApplyRemote'

const remote = { state: 'loaded', code: 'new', pendingWrites: false } as const

test('applies a change from another device', () =>
  expect(shouldApplyRemote({ remote, current: 'old', unsaved: false })).toBe(true))
test('keeps unsaved typing', () =>
  expect(shouldApplyRemote({ remote, current: 'old', unsaved: true })).toBe(false))
test('ignores the same code', () =>
  expect(shouldApplyRemote({ remote, current: 'new', unsaved: false })).toBe(false))
test("ignores this device's own write", () =>
  expect(
    shouldApplyRemote({ remote: { ...remote, pendingWrites: true }, current: 'old', unsaved: false }),
  ).toBe(false))
test('ignores unavailable content', () =>
  expect(
    shouldApplyRemote({ remote: { state: 'unavailable' }, current: 'old', unsaved: false }),
  ).toBe(false))
