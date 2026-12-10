import { expect, test } from '@playwright/test'
import { openRunner, result, run, start, stop, waitForDone } from './helper'

test.beforeEach(({ page }) => openRunner(page))

test('prints output', async ({ page }) => {
  const r = await run(page, 'js', 'console.log([1,2], "a")\nconsole.error("bad")')
  expect(r.lines).toEqual([
    { stream: 'stdout', text: '[1, 2] a' },
    { stream: 'stderr', text: 'bad' },
  ])
  expect(r.error).toBeUndefined()
})

test('runs TypeScript', async ({ page }) => {
  expect((await run(page, 'ts', 'const x: number = 1; console.log(x)')).text).toBe('1')
})

test('reports the line of a runtime error', async ({ page }) => {
  const { error } = await run(page, 'js', "\n\nthrow new Error('boom')")
  expect(error?.message).toContain('boom')
  expect(error?.line).toBe(3)
})

test('keeps error lines right in TypeScript', async ({ page }) => {
  const { error } = await run(page, 'ts', 'interface A {\n  x: number\n}\nconst a = null as any\na.x')
  expect(error?.line).toBe(5)
})

test('reports the line of a syntax error', async ({ page }) => {
  expect((await run(page, 'js', '\nlet = ')).error?.line).toBe(2)
})

test('reports a thrown value that is not an error', async ({ page }) => {
  expect((await run(page, 'js', 'throw { a: 1 }')).error?.message).toContain('{ a: 1 }')
})

test('supports top-level await', async ({ page }) => {
  expect((await run(page, 'js', 'console.log(await Promise.resolve(7))')).text).toBe('7')
})

test('shows output printed after the run ends', async ({ page }) => {
  const id = await start(page, 'js', "setTimeout(() => console.log('late'), 100)")
  await waitForDone(page, id)
  await expect.poll(async () => (await result(page, id)).text).toBe('late')
})

test('shows errors thrown after the run ends', async ({ page }) => {
  const id = await start(page, 'js', "setTimeout(() => { throw new Error('late') }, 50)")
  await waitForDone(page, id)
  await expect.poll(async () => (await result(page, id)).text).toContain('late')
})

test('recovers from infinite recursion', async ({ page }) => {
  const { error } = await run(page, 'js', 'function f(){f()} f()')
  expect(error?.message).toContain('Maximum call stack')
  expect((await run(page, 'js', 'console.log(1)')).text).toBe('1')
})

test('stops an endless loop', async ({ page }) => {
  const id = await start(page, 'js', 'while(true) console.log(1)')
  await expect.poll(async () => (await result(page, id)).lines.length).toBeGreaterThan(0)
  await stop(page, id)
  expect((await run(page, 'js', 'console.log(2)')).text).toBe('2')
})

test('cannot use the network', async ({ page }) => {
  const r = await run(page, 'js', "try { await fetch('http://localhost:5174/') ; console.log('open') } catch { console.log('blocked') }")
  expect(r.text).toBe('blocked')
})

test('cannot import remote code', async ({ page }) => {
  const r = await run(page, 'js', "try { importScripts('https://cdn.jsdelivr.net/npm/lodash') ; console.log('open') } catch { console.log('blocked') }")
  expect(r.text).toBe('blocked')
})

test("cannot reach the app's storage", async ({ page }) => {
  const r = await run(
    page,
    'js',
    "try { await new Promise((ok, no) => { const q = indexedDB.open('x'); q.onsuccess = ok; q.onerror = no }); console.log('open') } catch { console.log('blocked') }",
  )
  expect(r.text).toBe('blocked')
})

test('is served with the headers used on Vercel', async ({ request }) => {
  const response = await request.get('/runner.html')
  expect(response.headers()['content-security-policy']).toBe('sandbox allow-scripts')
})

test('shortens one enormous line', async ({ page }) => {
  const { text } = await run(page, 'js', "console.log(...new Array(3000).fill('x'.repeat(10000)))")
  expect(text.length).toBeLessThan(11_000)
})
