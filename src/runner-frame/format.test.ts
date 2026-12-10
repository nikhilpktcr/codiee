import { formatValue } from './format'

test('strings print bare at top level', () => expect(formatValue('a')).toBe('a'))
test('nested values', () => expect(formatValue([1, 'a', { b: null }])).toBe("[1, 'a', { b: null }]"))
test('primitives', () => {
  expect([undefined, null, true, 1n, NaN, -0].map(formatValue)).toEqual(['undefined', 'null', 'true', '1n', 'NaN', '-0'])
})
test('empty containers', () => {
  expect(formatValue([])).toBe('[]')
  expect(formatValue({})).toBe('{}')
})
test('Map and Set', () => {
  expect(formatValue(new Map([['a', 1]]))).toBe("Map(1) { 'a' => 1 }")
  expect(formatValue(new Set([1]))).toBe('Set(1) { 1 }')
})
test('typed arrays', () => expect(formatValue(new Uint8Array([1, 2]))).toBe('Uint8Array(2) [1, 2]'))
test('class instances and functions', () => {
  class ListNode {
    val = 1
    next = null
  }
  expect(formatValue(new ListNode())).toBe('ListNode { val: 1, next: null }')
  expect(formatValue(function go() {})).toBe('[Function go]')
})
test('errors', () => expect(formatValue(new TypeError('bad'))).toBe('TypeError: bad'))
test('circular values', () => {
  const o: Record<string, unknown> = { n: 1 }
  o.self = o
  expect(formatValue(o)).toBe('{ n: 1, self: [Circular] }')
})
test('the same object twice is not circular', () => {
  const x = { a: 1 }
  expect(formatValue([x, x])).toBe('[{ a: 1 }, { a: 1 }]')
})
test('long text is shortened', () => {
  expect(formatValue('x'.repeat(20_000))).toBe('x'.repeat(10_000) + '... (shortened)')
})
test('a huge array is cut off without formatting all of it', () => {
  expect(formatValue(new Array(5_000_000).fill(1))).toMatch(/\.\.\. \(shortened\)$/)
})
test('a very deep list does not throw', () => {
  let head: unknown = null
  for (let i = 0; i < 100_000; i++) head = { next: head }
  expect(formatValue(head)).toContain('...')
})
test('a throwing getter does not throw', () => {
  const o = { get a() { throw new Error('x') } }
  expect(() => formatValue(o)).not.toThrow()
})
