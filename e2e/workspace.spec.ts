import { expect, test, type Page } from '@playwright/test'

// The real app, with Firebase replaced by local storage.
const FAKES: Record<string, string> = {
  '**/src/firebase.ts*': `export const firebaseReady = true; export const auth = {}; export const db = {}; export const clearLocalData = async () => {}`,
  '**/src/auth/useAuth.ts*': `
    export const useAuth = () => ({ user: { uid: 'u' }, loading: false, signIn() {}, async signOut() {}, async confirmIdentity() {}, async remove() {} })`,
  '**/src/storage/storage.ts*': `
    const read = (k, d) => JSON.parse(localStorage.getItem(k) ?? JSON.stringify(d))
    const write = (k, v) => localStorage.setItem(k, JSON.stringify(v))
    export function createStorage() {
      let watcher
      const setNodes = (n) => { write('nodes', n); watcher(n) }
      const nodes = () => read('nodes', [])
      return {
        watchNodes(cb) { watcher = cb; cb(nodes()); return () => {} },
        watchContent(id, cb) {
          cb({ state: 'loaded', code: read('code-' + id, ''), pendingWrites: false })
          return () => {}
        },
        create(type, parentId, name) {
          const id = crypto.randomUUID()
          setNodes([...nodes(), { id, type, name, parentId }])
          return { id, saved: Promise.resolve() }
        },
        async rename(id, name) { setNodes(nodes().map((n) => (n.id === id ? { ...n, name } : n))) },
        async move(id, parentId) { setNodes(nodes().map((n) => (n.id === id ? { ...n, parentId } : n))) },
        async remove(ids) { setNodes(nodes().filter((n) => !ids.includes(n.id))) },
        async saveCode(id, code) { write('code-' + id, code) },
        async loadWorkspace() { return read('ws', { openFileId: null, expandedFolderIds: [], cursors: {} }) },
        async saveWorkspace(s) { write('ws', s) },
        async loadPhone() { return read('phone', '') },
        async savePhone(p) { write('phone', p ?? '') },
        async deleteEverything() { localStorage.clear() },
      }
    }`,
}

const output = (page: Page) => page.getByRole('region', { name: 'Output' })

async function newFile(page: Page, name: string) {
  await page.getByRole('button', { name: 'New file' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill(name)
  await page.keyboard.press('Enter')
  await expect(page.locator('.file-name')).toHaveText(name)
  await expect(page.locator('.monaco-editor').first()).toBeVisible()
  await page.locator('.monaco-editor .view-lines').click()
}
/** Pastes, so that the editor does not add closing brackets or indentation. */
async function write(page: Page, code: string) {
  await page.keyboard.press('Control+A')
  await page.evaluate((t) => navigator.clipboard.writeText(t), code)
  await page.keyboard.press("Control+V")
  // Pasting reads the clipboard asynchronously.
  await expect(page.locator(".view-lines")).toContainText(code.split("\n")[0])
}

test.beforeEach(async ({ page }) => {
  for (const [url, body] of Object.entries(FAKES))
    await page.route(url, (r) => r.fulfill({ body, contentType: 'text/javascript' }))
  await page.goto('/')
})

test('runs each language', async ({ page }) => {
  await newFile(page, 'a.js')
  await write(page, 'console.log([1, 2])')
  await page.getByRole('button', { name: 'Run' }).click()
  await expect(output(page)).toContainText('[1, 2]')
  await expect(output(page)).toContainText('Finished in')

  await newFile(page, 'b.ts')
  await write(page, 'const x: number = 42; console.log(x)')
  await page.keyboard.press('Control+Enter')
  await expect(output(page)).toContainText('42')

  await newFile(page, 'c.py')
  await write(page, 'print(sum([3, 4]))')
  await page.keyboard.press('Control+Enter')
  await expect(output(page)).toContainText('7', { timeout: 30_000 })
})

test('stops an endless loop by hand and by time limit', async ({ page }) => {
  await newFile(page, 'a.js')
  await write(page, 'while (true) {}')
  await page.keyboard.press('Control+Enter')
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(output(page).getByText('Stopped', { exact: true })).toBeVisible()
  await page.keyboard.press('Control+Enter')
  await expect(output(page)).toContainText('Stopped after 10 seconds', { timeout: 15_000 })
})

test('resumes after a reload', async ({ page }) => {
  await page.getByRole('button', { name: 'New folder' }).click()
  await page.getByRole('textbox', { name: 'Name' }).fill('arrays')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'arrays', exact: true }).click()
  await newFile(page, 'a.js')
  await write(page, 'let a = 1\nlet b = 2\nlet c = 3')
  await page.keyboard.press('ArrowUp')
  await expect(page.getByRole('status').getByText('Saved')).toBeVisible()
  await page.waitForTimeout(1500)
  await page.reload()
  await expect(page.locator('.view-lines')).toContainText('let b = 2')
  await expect(page.getByRole('button', { name: 'a.js', exact: true })).toBeVisible()
  await page.keyboard.type('X')
  await expect(page.locator('.view-lines')).toContainText('let b = 2X')
})

test('shows TypeScript errors, but not for names shared with browsers', async ({ page }) => {
  await newFile(page, 'a.ts')
  await write(page, "const name = 'a'; console.log(name)\nconst wrong: number = 'text'\nawait 0")
  await expect(page.locator('.squiggly-error')).toHaveCount(1, { timeout: 15_000 })
})

test('keeps fast typing', async ({ page }) => {
  await newFile(page, 'a.py')
  const text = 'abcdefghijklmnopqrstuvwxyz'.repeat(4)
  await page.keyboard.type(text)
  await expect(page.locator('.view-lines')).toContainText(text)
})

test('looks right', async ({ page }) => {
  await newFile(page, 'two-sum.py')
  await write(page, 'def two_sum(nums, target):\n    return nums\n\nprint(two_sum([1, 2], 3))\n1 / 0')
  await page.keyboard.press('Control+Enter')
  await expect(output(page)).toContainText('ZeroDivisionError', { timeout: 30_000 })
  await page.screenshot({ path: 'test-results/screen.png' })
})

for (const [name, comment] of [
  ['a.js', '// abc'],
  ['a.ts', '// abc'],
  ['a.py', '# abc'],
])
  test(`Ctrl+/ comments a line in ${name}`, async ({ page }) => {
    await newFile(page, name)
    await page.keyboard.type('abc')
    await page.keyboard.press('Control+/')
    await expect(page.locator('.view-lines')).toHaveText(comment)
    await page.keyboard.press('Control+/')
    await expect(page.locator('.view-lines')).toHaveText('abc')
  })

for (const name of ['a.js', 'a.ts', 'a.py'])
  test(`Ctrl+A then Ctrl+/ comments all of ${name}`, async ({ page }) => {
    await newFile(page, name)
    await write(page, 'abc\n\nif x:\n  def')
    const mark = name.endsWith('py') ? '# ' : '// '
    const code = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('code-')).map((k) => JSON.parse(localStorage[k]).replace(/\r/g, '')).join())
    await page.keyboard.press('Control+A')
    await page.keyboard.press('Control+/')
    await expect.poll(code).toBe(`${mark}abc\n\n${mark}if x:\n${mark}  def`)
    await page.keyboard.press('Control+A')
    await page.keyboard.press('Control+/')
    await expect.poll(code).toBe('abc\n\nif x:\n  def')
  })

for (const [when, act] of [
  ['clicking Run', (page: Page) => page.getByRole('button', { name: 'Run' }).click()],
  ['clicking the file', (page: Page) => page.getByRole('button', { name: 'a.js', exact: true }).click()],
  ['clicking empty space', (page: Page) => page.locator('.file-name').click()],
] as const)
  test(`Ctrl+A then Ctrl+/ works after ${when}`, async ({ page }) => {
    await newFile(page, 'a.js')
    await write(page, 'let a = 1')
    await act(page)
    await page.keyboard.press('Control+A')
    await page.keyboard.press('Control+/')
    await expect(page.locator('.view-lines')).toHaveText('// let a = 1')
  })

test('the number pad slash comments too', async ({ page }) => {
  await newFile(page, 'a.js')
  await write(page, 'let a = 1')
  await page.keyboard.press('Control+NumpadDivide')
  await expect(page.locator('.view-lines')).toHaveText('// let a = 1')
})

test('Ctrl+A still selects the name being typed', async ({ page }) => {
  await newFile(page, 'a.js')
  await page.getByRole('button', { name: 'New file' }).click()
  await page.keyboard.type('wrong.js')
  await page.keyboard.press('Control+A')
  await page.keyboard.type('b.js')
  await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('b.js')
})

test('goes to the line of an error', async ({ page }) => {
  await newFile(page, 'a.js')
  await write(page, 'let a = 1\nnull.x\nlet b = 2')
  await page.keyboard.press('Control+Enter')
  await page.getByRole('button', { name: 'Go to line 2' }).click()
  await page.keyboard.press('Home')
  await page.keyboard.type('// ')
  await expect(page.locator('.view-lines')).toContainText('// null.x')
})

test('remembers panel sizes and a hidden sidebar', async ({ page }) => {
  const width = async () => (await output(page).boundingBox())!.width
  const before = await width()
  const bar = (await page.getByRole('separator', { name: 'Resize output' }).boundingBox())!
  await page.mouse.move(bar.x + bar.width / 2, bar.y + 100)
  await page.mouse.down()
  await page.mouse.move(bar.x - 100, bar.y + 100, { steps: 4 })
  await page.mouse.up()
  expect(await width()).toBeGreaterThan(before + 80)
  const after = await width()
  await page.getByRole('button', { name: 'Hide files' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Show files' })).toBeVisible()
  expect(Math.abs((await width()) - after)).toBeLessThan(3)
})

test('looks right with no file open, and signed out', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'New Python file' })).toBeVisible()
  await page.screenshot({ path: 'test-results/start.png' })
  await page.route('**/src/auth/useAuth.ts*', (r) =>
    r.fulfill({
      contentType: 'text/javascript',
      body: 'export const useAuth = () => ({ user: null, loading: false, signIn() {}, signOut() {} })',
    }),
  )
  await page.reload()
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible()
  await expect(page.getByText('with Google')).toBeVisible()
  await page.setViewportSize({ width: 360, height: 740 })
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible()
  await expect(page.getByText('with Google')).toBeHidden()
  await page.screenshot({ path: 'test-results/sign-in-small.png' })
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.waitForTimeout(4000)
  await page.screenshot({ path: 'test-results/signin-typing.png' })
  await expect(page.getByText('Output: 20')).toBeVisible({ timeout: 25_000 })
  await page.waitForTimeout(800)
  await page.screenshot({ path: 'test-results/signin.png' })
  await page.setViewportSize({ width: 360, height: 700 })
  await page.screenshot({ path: 'test-results/signin-phone.png' })
})

for (const [name, code] of [
  ['a.js', 'const total = 1\nconsole.'],
  ['a.ts', 'const total = 1\nconsole.'],
  ['a.py', 'total = 1\ntot'],
])
  test(`never suggests code in ${name}`, async ({ page }) => {
    await newFile(page, name)
    await page.keyboard.type(code)
    await page.waitForTimeout(3000)
    await expect(page.locator('.suggest-widget .monaco-list-row')).toHaveCount(0)
    await page.keyboard.press('Control+Space')
    await page.waitForTimeout(1500)
    await expect(page.locator('.suggest-widget .monaco-list-row')).toHaveCount(0)
  })

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 }, hasTouch: true })
  const tab = (page: Page, name: string) =>
    page.getByRole('navigation', { name: 'Views' }).getByRole('button', { name })
  const fits = (page: Page) =>
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

  test('writes, runs and returns to code', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'New folder' })).toBeVisible()
    await page.screenshot({ path: 'test-results/phone-files.png' })
    expect(await fits(page)).toBe(true)
    await newFile(page, 'a.js')
    await write(page, 'console.log(40 + 2)')
    await expect(output(page)).toBeHidden()
    await page.screenshot({ path: 'test-results/phone-code.png' })
    expect(await fits(page)).toBe(true)
    await page.getByRole('button', { name: 'Run' }).tap()
    await expect(output(page)).toContainText('42')
    await page.screenshot({ path: 'test-results/phone-output.png' })
    expect(await fits(page)).toBe(true)
    await tab(page, 'Code').tap()
    await expect(page.locator('.view-lines')).toContainText('console.log')
  })

  test('types symbols without leaving the keyboard', async ({ page }) => {
    await newFile(page, 'a.py')
    await page.keyboard.type('x')
    await page.getByRole('button', { name: 'Insert [', exact: true }).tap()
    await page.keyboard.type('1')
    await expect(page.locator('.view-lines')).toHaveText('x[1]')
    await page.getByRole('button', { name: 'Undo' }).tap()
    await expect(page.locator('.view-lines')).not.toHaveText('x[1]')
  })

  test('stops a running program from the output', async ({ page }) => {
    await newFile(page, 'a.js')
    await write(page, 'while (true) {}')
    await page.getByRole('button', { name: 'Run' }).tap()
    await output(page).getByRole('button', { name: 'Stop' }).tap()
    await expect(output(page).getByText('Stopped', { exact: true })).toBeVisible()
  })

  test('going to an error line shows the code', async ({ page }) => {
    await newFile(page, 'a.js')
    await write(page, 'let a = 1\nnull.x')
    await page.getByRole('button', { name: 'Run' }).tap()
    await page.getByRole('button', { name: 'Go to line 2' }).tap()
    await expect(page.locator('.view-lines')).toBeVisible()
  })

  test('file actions are visible without a mouse', async ({ page }) => {
    await newFile(page, 'a.js')
    await tab(page, 'Files').tap()
    await expect(page.getByRole('button', { name: 'Actions for a.js' })).toHaveCSS('opacity', '1')
  })
})

test('fits screens of every size', async ({ page }) => {
  await newFile(page, 'a.js')
  for (const [width, height] of [[320, 568], [390, 844], [844, 390], [768, 1024], [901, 700], [1024, 768], [1440, 900], [2560, 1440]]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(200)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      `${width} wide`,
    ).toBeLessThanOrEqual(0)
  }
})

test('privacy policy can be read without signing in, on any screen', async ({ page }) => {
  await page.goto('/privacy')
  await expect(page.getByRole('heading', { name: 'Privacy policy' })).toBeVisible()
  await page.screenshot({ path: 'test-results/privacy.png' })
  await page.setViewportSize({ width: 360, height: 740 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('contact page sends a question without signing in', async ({ page }) => {
  await page.route('**/src/contactKey.ts*', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: "export const CONTACT_KEY = 'test'" }),
  )
  let works = false
  let sent: Record<string, string> = {}
  await page.route('https://api.web3forms.com/**', (route) => {
    sent = route.request().postDataJSON() ?? sent
    return route.fulfill({
      status: works ? 200 : 500,
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      json: { success: works },
    })
  })
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/contact')
  await page.getByLabel('Your name').fill('Asha')
  await page.getByLabel('Your email').fill('asha@example.com')
  await page.getByLabel('Your question').fill('How do I rename a file?')
  await page.screenshot({ path: 'test-results/contact.png', fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)

  await page.getByRole('button', { name: 'Send question' }).click()
  await expect(page.getByRole('alert')).toContainText('Could not send')
  await expect(page.getByLabel('Your question')).toHaveValue('How do I rename a file?')

  works = true
  await page.getByRole('button', { name: 'Send question' }).click()
  await expect(page.getByText('Question sent.')).toBeVisible()
  expect(sent).toMatchObject({ name: 'Asha', email: 'asha@example.com', message: 'How do I rename a file?' })
})

test('keeps an optional phone number', async ({ page }) => {
  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByLabel('Phone number (optional)').fill('+91 98765 43210')
  await page.getByRole('button', { name: 'Save phone number' }).click()
  await expect(page.getByText('Phone number saved.')).toBeVisible()
  await page.screenshot({ path: 'test-results/account.png' })
  await page.reload()
  await page.getByRole('button', { name: 'Account' }).click()
  await expect(page.getByLabel('Phone number (optional)')).toHaveValue('+919876543210')
  await page.getByRole('button', { name: 'Delete account' }).click()
  await page.screenshot({ path: 'test-results/account-delete.png' })
})
