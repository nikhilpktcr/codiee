const MAX_DEPTH = 10
const MAX_LENGTH = 10_000

export function shorten(text: string): string {
  return text.length > MAX_LENGTH ? text.slice(0, MAX_LENGTH) + '... (shortened)' : text
}

/** Text for a printed value, in the style of Node's console. Never throws. */
export function formatValue(value: unknown): string {
  if (typeof value === 'string') return shorten(value)
  // Stop formatting once there is more text than will be shown.
  let budget = MAX_LENGTH

  function list(open: string, parts: Iterable<() => string>, close: string, pad: string): string {
    const out: string[] = []
    for (const part of parts) {
      if (budget <= 0) break
      const text = part()
      budget -= text.length + 2
      out.push(text)
    }
    return out.length ? open + pad + out.join(', ') + pad + close : open + close
  }

  function format(v: unknown, depth: number, parents: unknown[]): string {
    if (typeof v === 'string') return `'${v}'`
    if (typeof v === 'bigint') return `${v}n`
    if (typeof v === 'function') return `[Function ${v.name || '(anonymous)'}]`
    if (Object.is(v, -0)) return '-0'
    if (typeof v !== 'object' || v === null) return String(v)
    if (parents.includes(v)) return '[Circular]'
    if (v instanceof Error) return `${v.name}: ${v.message}`
    if (v instanceof Date || v instanceof RegExp) return String(v)
    if (depth >= MAX_DEPTH) return '...'

    const inside = [...parents, v]
    const sub = (x: unknown) => format(x, depth + 1, inside)

    if (Array.isArray(v)) return list('[', map(v, (x) => () => sub(x)), ']', '')
    if (ArrayBuffer.isView(v) && !(v instanceof DataView)) {
      const a = v as unknown as ArrayLike<unknown> & Iterable<unknown>
      return list(`${v.constructor.name}(${a.length}) [`, map(a, (x) => () => sub(x)), ']', '')
    }
    if (v instanceof Map)
      return list(`Map(${v.size}) {`, map(v, ([k, x]) => () => `${sub(k)} => ${sub(x)}`), '}', ' ')
    if (v instanceof Set) return list(`Set(${v.size}) {`, map(v, (x) => () => sub(x)), '}', ' ')

    const name = Object.getPrototypeOf(v)?.constructor?.name
    const prefix = name && name !== 'Object' ? `${name} ` : ''
    const read = (k: string) => () => {
      const key = /^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`
      let x: unknown
      try {
        x = (v as Record<string, unknown>)[k]
      } catch {
        return `${key}: [Throws]`
      }
      return `${key}: ${sub(x)}`
    }
    return list(`${prefix}{`, map(Object.keys(v), read), '}', ' ')
  }

  try {
    return shorten(budgeted(format(value, 0, []), budget))
  } catch {
    return '[Cannot display value]'
  }
}

function budgeted(text: string, budget: number): string {
  return budget <= 0 && text.length <= MAX_LENGTH ? text + '... (shortened)' : text
}

function* map<T, R>(items: Iterable<T>, fn: (item: T) => R): Iterable<R> {
  for (const item of items) yield fn(item)
}
