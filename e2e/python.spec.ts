import { expect, test } from '@playwright/test'
import { DEMO_ANSWER, DEMO_CODE } from '../src/ui/loginDemo'
import { openRunner, result, run, start, stop } from './helper'

const requests = (page: import('@playwright/test').Page) =>
  page.evaluate(() => window.runner.messages.filter((m) => m.type === 'need-pyodide').length)

test.describe('with Python available', () => {
  test.beforeEach(({ page }) => openRunner(page))

  test('prints output', async ({ page }) => {
    const r = await run(page, 'py', 'print([1, 2])')
    expect(r.lines).toEqual([{ stream: 'stdout', text: '[1, 2]' }])
    expect(r.statuses).toEqual(['loading-python', 'started'])
    expect(r.error).toBeUndefined()
  })

  test('prints text without a final newline', async ({ page }) => {
    expect((await run(page, 'py', "print('a', end='')")).text).toBe('a')
  })

  test('prints blank lines', async ({ page }) => {
    expect((await run(page, 'py', "print('a')\nprint()\nprint('b')")).text).toBe('a\n\nb')
  })

  test('has the standard library', async ({ page }) => {
    const r = await run(page, 'py', 'import heapq; h=[3,1]; heapq.heapify(h); print(h[0])')
    expect(r.text).toBe('1')
  })

  test('runs code guarded by __main__', async ({ page }) => {
    expect((await run(page, 'py', "if __name__ == '__main__':\n  print(1)")).text).toBe('1')
  })

  test('can define a class and a dataclass', async ({ page }) => {
    const code = 'from dataclasses import dataclass\n@dataclass\nclass N:\n  v: int\nprint(N(1))'
    expect((await run(page, 'py', code)).text).toBe('N(v=1)')
  })

  test('reports the line of a runtime error', async ({ page }) => {
    const { error } = await run(page, 'py', 'x = 1\nx / 0')
    expect(error?.message).toContain('ZeroDivisionError')
    expect(error?.message).not.toContain('_pyodide')
    expect(error?.line).toBe(2)
  })

  test('reports the line of a syntax error', async ({ page }) => {
    const { error } = await run(page, 'py', 'x = 1\ndef')
    expect(error?.message).toContain('SyntaxError')
    expect(error?.message).not.toContain('_pyodide')
    expect(error?.line).toBe(2)
  })

  test('starts each run fresh', async ({ page }) => {
    await run(page, 'py', 'a = 1')
    expect((await run(page, 'py', 'print(a)')).error?.message).toContain('NameError')
  })

  test('explains that input is not supported', async ({ page }) => {
    expect((await run(page, 'py', 'input()')).error?.message).toContain(
      'input() is not supported. Put test values in the code.',
    )
  })

  test('recovers from infinite recursion', async ({ page }) => {
    const { error } = await run(page, 'py', 'def f(): f()\nf()')
    expect(error?.message).toContain('RecursionError')
    expect((await run(page, 'py', 'print(1)')).text).toBe('1')
  })

  test('stops an endless loop without downloading again', async ({ page }) => {
    const id = await start(page, 'py', "print('go')\nwhile True: pass")
    await expect.poll(async () => (await result(page, id)).text, { timeout: 30_000 }).toBe('go')
    await stop(page, id)
    expect((await run(page, 'py', 'print(2)')).text).toBe('2')
    expect(await requests(page)).toBe(1)
  })

  test('a new run replaces one in progress', async ({ page }) => {
    const id = await start(page, 'py', "print('go')\nwhile True: pass")
    await expect.poll(async () => (await result(page, id)).text, { timeout: 30_000 }).toBe('go')
    expect((await run(page, 'py', 'print(2)')).text).toBe('2')
  })

  test('works after running JavaScript', async ({ page }) => {
    await run(page, 'py', 'print(1)')
    await run(page, 'js', 'console.log(1)')
    expect((await run(page, 'py', 'print(2)')).text).toBe('2')
    expect(await requests(page)).toBe(1)
  })

  test('cannot use the network', async ({ page }) => {
    const code =
      "from js import XMLHttpRequest\ntry:\n  x = XMLHttpRequest.new()\n  x.open('GET', 'http://localhost:5174/', False)\n  x.send()\n  print('open')\nexcept Exception:\n  print('blocked')"
    expect((await run(page, 'py', code)).text).toBe('blocked')
  })
})

test('reports a failed download and asks again next time', async ({ page }) => {
  await openRunner(page, 'fail')
  expect((await run(page, 'py', 'print(1)')).error?.message).toBe('no download')
  await run(page, 'py', 'print(1)')
  expect(await requests(page)).toBe(2)
})

test.describe('memoized recursion', () => {
  test.beforeEach(({ page }) => openRunner(page))
  const memo = (body: string, call: string) =>
    `from functools import cache\n@cache\ndef f(n):\n  ${body}\nprint(${call})`

  test('reaches useful depths', async ({ page }) => {
    expect((await run(page, 'py', memo('return 0 if n == 0 else 1 + f(n - 1)', 'f(900)'))).text).toBe('900')
  })

  test('never ending is an error', async ({ page }) => {
    const { error } = await run(page, 'py', memo('return f(n + 1)', 'f(0)'))
    expect(error?.message).toContain('RecursionError')
    expect((await run(page, 'py', 'print(1)')).text).toBe('1')
  })

  test('a crash of Python itself is an error, and the next run works', async ({ page }) => {
    const code = 'import sys\nsys.setrecursionlimit(10**6)\nclass A:\n  def __repr__(self): return repr(self)\nrepr(A())'
    const { error } = await run(page, 'py', code)
    expect(error?.message).toContain('Recursion too deep')
    expect((await run(page, 'py', 'print(1)')).text).toBe('1')
  })

  test('cache still reports its use', async ({ page }) => {
    const code = memo('return n', 'f(1), f(1), f.cache_info().hits')
    expect((await run(page, 'py', code)).text).toBe('1 1 1')
  })
})

test('the code on the sign-in screen is correct', async ({ page }) => {
  await openRunner(page)
  const { text, error } = await run(page, 'py', DEMO_CODE)
  expect(error).toBeUndefined()
  expect(text).toBe(String(DEMO_ANSWER))
})
