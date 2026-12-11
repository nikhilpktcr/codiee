import { normalizePhone } from './phone'

test.each([
  ['+91 98765 43210', '+919876543210'],
  ['+1 (415) 555-0132', '+14155550132'],
])('accepts %s', (typed, stored) => expect(normalizePhone(typed)).toBe(stored))

test.each(['9876543210', '+12', '+91 abc', '+0123456789', '+1234567890123456', ''])(
  'rejects %j',
  (typed) => expect(normalizePhone(typed)).toBeNull(),
)
