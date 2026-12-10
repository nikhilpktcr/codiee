# DSA Playground Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A private browser playground that runs JS, TS and Python, autosaves nested folders of code to Firebase, and resumes where the user stopped.

**Architecture:** A static React app talks to Firestore for login and files. User code runs in Web Workers inside a sandboxed iframe, reached only by `postMessage`. Folder logic, autosave and the run client are plain TypeScript with no React or Firebase imports, so they can be unit tested.

**Tech Stack:** Vite, React, TypeScript, Monaco, Firebase (Auth, Firestore), Sucrase, Pyodide 0.27.7, Vitest, Playwright, Vercel

**Spec:** `docs/superpowers/specs/2026-12-10-dsa-playground-design.md`

## Global Constraints

- Work on branch `feat/playground`, never directly on `main`.
- The iframe uses exactly `sandbox="allow-scripts"`. Never add `allow-same-origin`.
- Only code and Pyodide files enter the iframe; no tokens or Firebase objects.
- Render program output as text, never HTML.
- Autosave delay: 1 second. Run limit: 10 seconds, excluding Pyodide loading. Output cap: 5,000 lines.
- Languages come from the extension: `.js`, `.ts`, `.py`.
- Shortcuts: `Ctrl/Cmd+Enter` runs, `Ctrl/Cmd+S` saves.
- Dark theme, desktop layout.
- Never commit personal UIDs, emails, or `.env.local`.
- Use the current stable version of each library, except `pyodide`, pinned at exactly `0.27.7` (it still supports classic workers).

## Review Focus

1. Opening an uncached file while offline: shows "unavailable", never a blank editor that could overwrite the saved code. (Task 6)
2. Switching files quickly: code never saves to the wrong file. (Tasks 2 and 8)
3. Deleting a file with an unsaved edit: the file is not recreated. (Task 2)
4. Printing a circular object or one enormous line: readable, shortened output and no freeze. (Task 3)
5. Infinite recursion in JS or Python: shows an error, and the next run works. (Tasks 3 and 4)

## File Structure

| File | Responsibility |
|---|---|
| `src/types.ts` | Shared types |
| `src/tree/tree.ts` | Pure folder logic |
| `src/autosave/autosave.ts` | Debounce, flush, status |
| `src/runners/protocol.ts` | Message types and validation |
| `src/runners/runClient.ts` | App-side run lifecycle and time limit |
| `src/runners/pyodideAssets.ts` | Download Pyodide files in the app page |
| `src/runners/RunnerFrame.tsx` | The iframe, connected to the run client |
| `src/runner-frame/` | Code inside the iframe: `frame.ts`, `jsWorker.ts`, `pyWorker.ts`, `format.ts`, `outputBuffer.ts` |
| `public/runner.html` | Sandboxed page with its CSP |
| `src/firebase.ts`, `src/auth/useAuth.ts` | Firebase setup and sign-in |
| `src/storage/storage.ts` | All Firestore reads and writes |
| `src/ui/` | Screens and panels |
| `firestore.rules`, `vercel.json` | Access rules and response headers |

Two generated outputs are gitignored: `public/runner.js` and `public/pyodide/0.27.7/`. Workers with an opaque origin cannot load scripts by URL, and Vite inlines workers only in builds. The iframe script is therefore prebuilt as one classic IIFE file for both dev and production.

---

### Task 1: Project setup and folder logic

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `.gitignore`, `src/main.tsx`, `src/types.ts`, `src/tree/tree.ts`
- Test: `src/tree/tree.test.ts`

**Interfaces:**
- Produces, in `src/types.ts`:

```ts
export type Language = 'js' | 'ts' | 'py'
export type NodeType = 'folder' | 'file'
export interface TreeNode { id: string; type: NodeType; name: string; parentId: string | null }
export interface TreeItem extends TreeNode { children: TreeItem[] }
export interface CursorState { line: number; column: number; scrollTop: number }
export interface WorkspaceState {
  openFileId: string | null
  expandedFolderIds: string[]
  cursors: Record<string, CursorState>
}
```

- Produces, in `src/tree/tree.ts`:

```ts
buildTree(nodes: TreeNode[]): TreeItem[]            // folders first, then case-insensitive name
languageOf(name: string): Language | null
validateName(nodes: TreeNode[], parentId: string | null, name: string, type: NodeType, selfId?: string): string | null
canMove(nodes: TreeNode[], id: string, newParentId: string | null): boolean
descendantIds(nodes: TreeNode[], id: string): string[]  // includes id
```

- [ ] **Step 1: Scaffold.** Create the branch. Write the config files by hand, since the repo is not empty. Vitest runs `src/**/*.test.ts` in the node environment. Scripts: `test` (`vitest run`), `typecheck` (`tsc --noEmit`), `dev`, `build`. `src/main.tsx` renders `codiee`. `.gitignore` covers `node_modules`, `dist`, `.env.local`, `public/runner.js`, `public/pyodide`, `test-results`.

- [ ] **Step 2: Write the failing tests**

```ts
const n = (id: string, type: NodeType, name: string, parentId: string | null = null): TreeNode => ({ id, type, name, parentId })
const nodes = [n('b', 'file', 'b.py'), n('A', 'folder', 'arrays'), n('T', 'folder', 'two', 'A'), n('f', 'file', 'two-sum.py', 'T')]

test('nests, folders first', () => {
  const t = buildTree(nodes)
  expect(t.map(x => x.id)).toEqual(['A', 'b'])
  expect(t[0].children[0].children[0].id).toBe('f')
})
test('orphan is shown at root', () => expect(buildTree([n('x', 'file', 'x.js', 'gone')])[0].id).toBe('x'))
test('language', () => {
  expect(languageOf('a.b.TS')).toBe('ts')
  expect(languageOf('a.txt')).toBeNull()
})
test('names', () => {
  expect(validateName(nodes, null, 'B.PY', 'file')).toBe('That name is already used here.')
  expect(validateName(nodes, null, 'b.py', 'file', 'b')).toBeNull()
  expect(validateName(nodes, null, 'x.txt', 'file')).toBe('Use a .js, .ts or .py file name.')
  expect(validateName(nodes, null, '  ', 'folder')).toBe('Enter a name.')
})
test('moves', () => {
  expect(canMove(nodes, 'A', 'T')).toBe(false)
  expect(canMove(nodes, 'A', 'A')).toBe(false)
  expect(canMove(nodes, 'f', 'b')).toBe(false)                                  // target is a file
  expect(canMove([...nodes, n('g', 'file', 'b.py', 'A')], 'b', 'A')).toBe(false) // name clash
  expect(canMove(nodes, 'f', null)).toBe(true)
})
test('descendants', () => expect(descendantIds(nodes, 'A').sort()).toEqual(['A', 'T', 'f']))
```

- [ ] **Step 3: Run** `npm test`. Expected: FAIL, `tree.ts` missing.
- [ ] **Step 4: Implement `tree.ts`** with the signatures above. Trim names before comparing.
- [ ] **Step 5: Run** `npm test; npm run typecheck`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: scaffold app and add folder logic`

---

### Task 2: Autosave

**Files:**
- Create: `src/autosave/autosave.ts`
- Test: `src/autosave/autosave.test.ts`

**Interfaces:**
- Produces:

```ts
export type SaveStatus = 'saved' | 'saving' | 'error'
export interface Autosaver {
  change(fileId: string, code: string): void
  flush(): void                      // start all pending saves now
  discard(fileId: string): void      // drop pending edits, for deleted files
  hasUnsaved(fileId: string): boolean // pending, in flight, or failed
}
export function createAutosaver(opts: {
  save(fileId: string, code: string): Promise<void>
  onStatus(status: SaveStatus): void
  delayMs?: number                   // default 1000
}): Autosaver
```

A Firestore write promise does not resolve while offline, so saves must never wait for earlier ones. The UI shows "Offline" when `navigator.onLine` is false.

- [ ] **Step 1: Write the failing tests**, using fake timers and `save = vi.fn().mockResolvedValue(undefined)`

```ts
test('saves once, 1s after the last change', async () => {
  a.change('f', '1'); vi.advanceTimersByTime(900); a.change('f', '2'); vi.advanceTimersByTime(999)
  expect(save).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(save.mock.calls).toEqual([['f', '2']])
  expect(onStatus.mock.calls.flat()).toEqual(['saving', 'saved'])
})
test('keeps edits to two files separate', async () => {
  a.change('f', 'F'); a.change('g', 'G'); await vi.advanceTimersByTimeAsync(1000)
  expect(save.mock.calls).toEqual([['f', 'F'], ['g', 'G']])
})
test('flush saves immediately, once', async () => {
  a.change('f', '1'); a.flush(); expect(save).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(2000); expect(save).toHaveBeenCalledTimes(1)
})
test('discarded file is never saved', async () => {
  a.change('f', '1'); a.discard('f'); await vi.advanceTimersByTimeAsync(2000)
  expect(save).not.toHaveBeenCalled(); expect(a.hasUnsaved('f')).toBe(false)
})
test('failed save is retried by flush', async () => {
  save.mockRejectedValueOnce(new Error('x')); a.change('f', '1'); await vi.advanceTimersByTimeAsync(1000)
  expect(onStatus).toHaveBeenLastCalledWith('error'); expect(a.hasUnsaved('f')).toBe(true)
  a.flush(); await vi.advanceTimersByTimeAsync(0)
  expect(save).toHaveBeenLastCalledWith('f', '1'); expect(a.hasUnsaved('f')).toBe(false)
})
test('a hung save does not block the next one', async () => {
  save.mockReturnValueOnce(new Promise(() => {})); a.change('f', '1'); a.flush(); a.change('f', '2'); a.flush()
  expect(save).toHaveBeenLastCalledWith('f', '2')
})
test('an old failure does not replace newer code', async () => {
  let fail!: (e: Error) => void
  save.mockReturnValueOnce(new Promise((_, r) => { fail = r })); a.change('f', 'old'); a.flush()
  a.change('f', 'new'); fail(new Error('x')); await vi.advanceTimersByTimeAsync(1000)
  expect(save).toHaveBeenLastCalledWith('f', 'new')
})
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, module missing.
- [ ] **Step 3: Implement.** Keep one timer and one version counter per file. A result counts only if its version is the file's latest.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add autosave`

---

### Task 3: Sandboxed JS/TS runner

**Files:**
- Create: `src/runners/protocol.ts`, `src/runner-frame/{frame,jsWorker,format,outputBuffer}.ts`, `public/runner.html`, `vite.runner.config.ts`, `playwright.config.ts`
- Modify: `package.json`
- Test: `src/runner-frame/{format,outputBuffer}.test.ts`, `src/runners/protocol.test.ts`, `e2e/runner.spec.ts`

**Interfaces:**
- Produces, in `src/runners/protocol.ts`:

```ts
export interface OutputLine { stream: 'stdout' | 'stderr'; text: string }
export interface RunError { message: string; line?: number }
export type ToFrame =
  | { type: 'run'; runId: string; language: Language; code: string }
  | { type: 'stop'; runId: string }
  | { type: 'pyodide-assets'; files: Record<string, ArrayBuffer> }
  | { type: 'pyodide-failed'; message: string }
export type FromFrame =
  | { type: 'ready' }
  | { type: 'need-pyodide' }
  | { type: 'status'; runId: string; status: 'loading-python' | 'started' }
  | { type: 'output'; runId: string; lines: OutputLine[] }
  | { type: 'done'; runId: string; durationMs: number; error?: RunError }
export function parseFromFrame(data: unknown): FromFrame | null  // null when malformed
```

- Produces: `formatValue(v: unknown): string`; `createOutputBuffer(emit: (lines: OutputLine[]) => void, now?: () => number): { push(line: OutputLine): void; flush(): void }`
- Produces, in `frame.ts`: `interface FrameRunner { run(runId: string, code: string): void; stop(): void }`, with one runner registered per language.

- [ ] **Step 1: Write the failing unit tests**

```ts
// format
expect(formatValue('a')).toBe('a')
expect(formatValue([1, 'a', { b: null }])).toBe("[1, 'a', { b: null }]")
expect(formatValue(new Map([['a', 1]]))).toBe("Map(1) { 'a' => 1 }")
expect(formatValue(new Set([1]))).toBe('Set(1) { 1 }')
const o: any = { n: 1 }; o.self = o
expect(formatValue(o)).toBe('{ n: 1, self: [Circular] }')
expect(formatValue('x'.repeat(20_000))).toBe('x'.repeat(10_000) + '... (shortened)')
// a 100,000-node linked list returns without throwing (depth limit 10, then '...')

// outputBuffer, with an injected clock
// 6,000 pushes then flush: 5,001 lines in total, the last being
//   { stream: 'stderr', text: 'Output limit reached (5,000 lines).' }
// pushes within 50 ms emit once; the first push 50 ms after the last emit emits synchronously

// protocol
expect(parseFromFrame({ type: 'output', runId: '1', lines: [{ stream: 'stdout', text: 5 }] })).toBeNull()
expect(parseFromFrame({ type: 'nope' })).toBeNull()
expect(parseFromFrame({ type: 'ready' })).toEqual({ type: 'ready' })
```

Emitting synchronously matters: a busy loop never lets a timer fire. Also set a 50 ms timer so async output is flushed.

- [ ] **Step 2: Run** `npm test`. Expected: FAIL. Implement the three modules, then rerun. Expected: PASS.

- [ ] **Step 3: Write `public/runner.html`**

```html
<!doctype html>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy"
  content="default-src 'none'; script-src 'self' 'unsafe-eval' blob:; worker-src blob:; connect-src 'none'" />
<script src="/runner.js"></script>
```

This is stricter than the spec's "except Pyodide": the app page supplies those files, so the frame needs no network at all.

- [ ] **Step 4: Add the build.** `vite.runner.config.ts` builds `src/runner-frame/frame.ts` as IIFE to `public/runner.js` (`emptyOutDir: false`, `publicDir: false`, `worker.format: 'iife'`). Workers are imported with `?worker&inline`. Add script `build:runner`, and run it first in `dev`, `build` and `test:e2e`.

- [ ] **Step 5: Write the failing Playwright tests.** Playwright starts `npm run dev`. A helper opens `/`, adds the sandboxed iframe, waits for `ready`, posts `run`, and collects messages until `done`.

| Test | Code | Expected |
|---|---|---|
| JS output | `console.log([1,2])` | stdout `[1, 2]`; `done` without error |
| TS types | `const x: number = 1; console.log(x)` as `ts` | `1` |
| Runtime error | `\n\nthrow new Error('boom')` | message contains `boom`, `line` is 3 |
| Syntax error | `\nlet = ` | error with `line` 2 |
| Top-level await | `console.log(await Promise.resolve(7))` | `7` |
| Late timer | `setTimeout(() => console.log('late'), 100)` | `late` arrives after `done` |
| Recursion | `function f(){f()} f()`, then `console.log(1)` | `Maximum call stack` error, then `1` |
| Loop and stop | `while(true) console.log(1)`, `stop`, then `console.log(2)` | page responsive, then `2` |
| Network blocked | `try { await fetch('/') } catch { console.log('blocked') }` | `blocked` |
| Storage blocked | `try { indexedDB.open('x').onerror = () => {}; console.log('open') } catch { console.log('blocked') }` | `blocked` |

- [ ] **Step 6: Run** `npm run test:e2e`. Expected: FAIL.
- [ ] **Step 7: Implement `frame.ts` and `jsWorker.ts`.**
  - The frame accepts messages only when `event.source === window.parent`, and starts a new worker for each run. The old worker lives until the next `run` or `stop`, so late timers still print.
  - The worker passes JS and TS through Sucrase (`transforms: ['typescript']`), which preserves lines and reports syntax error positions. It runs the result with `AsyncFunction`, ending in `//# sourceURL=user.js`. Runtime lines come from `user.js:LINE` in the stack, minus the two wrapper lines.
  - `console.log/info/debug` go to stdout; `warn/error` go to stderr.
- [ ] **Step 8: Run** `npm test; npm run test:e2e`. Expected: PASS.
- [ ] **Step 9: Commit** `feat: run JS and TS in a sandbox`

---

### Task 4: Python runner

**Files:**
- Create: `src/runner-frame/pyWorker.ts`, `scripts/copy-pyodide.mjs`
- Modify: `src/runner-frame/frame.ts`, `package.json`
- Test: `e2e/python.spec.ts`

**Interfaces:**
- Consumes: the protocol, `FrameRunner` and `createOutputBuffer` from Task 3.
- Produces: a frame that sends `need-pyodide` on the first Python run, accepts `pyodide-assets`, and sends `loading-python` then `started`. The assets are `pyodide.js`, `pyodide.asm.js`, `pyodide.asm.wasm`, `python_stdlib.zip` and `pyodide-lock.json`, served at `/pyodide/0.27.7/`.

- [ ] **Step 1: Add `copy-pyodide`,** which copies those five files from `node_modules/pyodide`. Run it before `dev`, `build` and `test:e2e`.

- [ ] **Step 2: Write the failing Playwright tests.** The helper answers `need-pyodide` by fetching the files in the page.

| Test | Code | Expected |
|---|---|---|
| Output | `print([1, 2])` | `[1, 2]`; statuses `loading-python`, `started` |
| No trailing newline | `print('a', end='')` | `a` |
| Standard library | `import heapq; h=[3,1]; heapq.heapify(h); print(h[0])` | `1` |
| Runtime error | `x = 1\nx / 0` | `ZeroDivisionError`, `line` 2 |
| Syntax error | `x = 1\ndef` | `SyntaxError`, `line` 2 |
| Fresh globals | `a = 1`, then `print(a)` | second run: `NameError` |
| `input()` | `input()` | message contains `input() is not supported. Put test values in the code.` |
| Recursion | `def f(): f()\nf()`, then `print(1)` | `RecursionError`, then `1` |
| Stop | `while True: pass`, `stop`, then `print(2)` | `2`, and only one `need-pyodide` overall |
| Assets fail | reply `pyodide-failed` | `done` with that message; the next run asks again |

- [ ] **Step 3: Run** `npm run test:e2e`. Expected: FAIL.
- [ ] **Step 4: Implement.** The frame keeps the assets and sends copies to each new Python worker. The worker has no network, so it loads Pyodide like this:

```ts
const url = 'https://pyodide.invalid/'
self.fetch = async (input) => {
  const name = String(input instanceof Request ? input.url : input).split('/').pop()!
  const type = name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'
  return new Response(files[name], { headers: { 'Content-Type': type } })
}
const text = (n: string) => new TextDecoder().decode(files[n])
;(0, eval)(text('pyodide.asm.js'))  // defines _createPyodideModule, so Pyodide skips importScripts
;(0, eval)(text('pyodide.js'))      // defines loadPyodide
const py = await (self as any).loadPyodide({ indexURL: url })
```

  Run with `runPythonAsync(code, { globals, filename: 'main.py' })` and a new globals dict containing `__name__ = '__main__'`. Flush `sys.stdout` and `sys.stderr` afterwards. The error line is the last `File "main.py", line N`; drop traceback frames above the first one. Replace `builtins.input` once at load.
- [ ] **Step 5: Run** `npm run test:e2e`. Expected: PASS. If Pyodide cannot load this way, stop and report; do not loosen the sandbox or CSP.
- [ ] **Step 6: Commit** `feat: run Python in the sandbox`

---

### Task 5: Run client

**Files:**
- Create: `src/runners/runClient.ts`, `src/runners/pyodideAssets.ts`, `src/runners/RunnerFrame.tsx`
- Test: `src/runners/runClient.test.ts`

**Interfaces:**
- Consumes: the protocol from Task 3.
- Produces:

```ts
export type RunOutcome =
  | { kind: 'finished'; durationMs: number }
  | { kind: 'error'; error: RunError }
  | { kind: 'stopped' }
  | { kind: 'timeout' }
export interface RunEvents {
  onStatus(s: 'loading-python' | 'running'): void
  onOutput(lines: OutputLine[]): void
  onEnd(o: RunOutcome): void           // exactly once per run
}
export interface RunClient {
  run(language: Language, code: string, events: RunEvents): void
  stop(): void
  receive(data: unknown): void
}
export function createRunClient(opts: {
  post(msg: ToFrame): void
  loadPyodideAssets(): Promise<Record<string, ArrayBuffer>>
  timeoutMs?: number                   // default 10_000
}): RunClient
export function loadPyodideAssets(): Promise<Record<string, ArrayBuffer>>
// RunnerFrame.tsx
export function useRunner(): { client: RunClient; frame: JSX.Element }
```

- [ ] **Step 1: Write the failing tests** with fake timers and a `post` spy. `id()` returns the `runId` of the last posted `run`.

```ts
test('run before ready is held until ready', () => {
  c.run('js', 'x', ev); expect(post).not.toHaveBeenCalled()
  c.receive({ type: 'ready' }); expect(post).toHaveBeenCalledWith(expect.objectContaining({ type: 'run', code: 'x' }))
})
// the remaining tests start with c.receive({ type: 'ready' }); c.run('js', 'x', ev)
test('limit starts at started, not at run', () => {
  vi.advanceTimersByTime(60_000); expect(ev.onEnd).not.toHaveBeenCalled()
  c.receive({ type: 'status', runId: id(), status: 'started' }); vi.advanceTimersByTime(10_000)
  expect(ev.onEnd).toHaveBeenCalledWith({ kind: 'timeout' })
  expect(post).toHaveBeenLastCalledWith({ type: 'stop', runId: id() })
})
test('output after done is delivered, and the limit then stops silently', () => {
  c.receive({ type: 'status', runId: id(), status: 'started' })
  c.receive({ type: 'done', runId: id(), durationMs: 5 })
  c.receive({ type: 'output', runId: id(), lines: [{ stream: 'stdout', text: 'late' }] })
  expect(ev.onOutput).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(10_000)
  expect(post).toHaveBeenLastCalledWith({ type: 'stop', runId: id() })
  expect(ev.onEnd).toHaveBeenCalledTimes(1)
})
test('stop ends once and ignores later messages', () => {
  const r = id(); c.stop(); c.receive({ type: 'done', runId: r, durationMs: 1 })
  expect(ev.onEnd.mock.calls).toEqual([[{ kind: 'stopped' }]])
})
test('messages from an earlier run are ignored', () => {
  const old = id(); const ev2 = mkEvents(); c.run('js', 'y', ev2)
  c.receive({ type: 'output', runId: old, lines: [] }); expect(ev2.onOutput).not.toHaveBeenCalled()
})
test('failed Python download is reported to the frame', async () => {
  load.mockRejectedValueOnce(new Error('x')); c.receive({ type: 'need-pyodide' }); await vi.advanceTimersByTimeAsync(0)
  expect(post).toHaveBeenLastCalledWith({ type: 'pyodide-failed', message: 'Could not download Python. Check your connection and run again.' })
})
test('malformed messages are ignored', () => expect(() => c.receive({ type: 'x' })).not.toThrow())
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** `loadPyodideAssets` rejects on any non-OK response. `useRunner` renders one hidden iframe with `src="/runner.html"` and `sandbox="allow-scripts"`. It passes on messages only when `event.source === iframe.contentWindow`, and posts with target origin `'*'` (an opaque origin cannot be named).
- [ ] **Step 4: Run** `npm test; npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add run client`

---

### Task 6: Sign-in and storage

**Files:**
- Create: `src/firebase.ts`, `src/auth/useAuth.ts`, `src/storage/storage.ts`, `firestore.rules`, `firebase.json`, `.env.example`, `src/ui/{App,SignIn,Notice}.tsx`
- Modify: `src/main.tsx`
- Test: `src/storage/storage.test.ts`

**Interfaces:**
- Consumes: the types from Task 1.
- Produces:

```ts
// firebase.ts: auth and db are null when configuration is missing
export const firebaseReady: boolean
// useAuth.ts
export function useAuth(): { user: User | null; loading: boolean; signIn(): Promise<void>; signOut(): Promise<void> }
// storage.ts
export type ContentState =
  | { state: 'loaded'; code: string; pendingWrites: boolean }
  | { state: 'unavailable' }           // offline and not cached
  | { state: 'missing' }
export function toContentState(s: { exists: boolean; code?: string; fromCache: boolean; pendingWrites: boolean }): ContentState
export function createStorage(db: Firestore, uid: string): {
  watchNodes(cb: (n: TreeNode[]) => void, onError: (e: FirestoreError) => void): () => void
  watchContent(fileId: string, cb: (c: ContentState) => void, onError: (e: FirestoreError) => void): () => void
  createFolder(parentId: string | null, name: string): string      // new ID
  createFile(parentId: string | null, name: string): string        // new ID
  rename(id: string, name: string): Promise<void>
  move(id: string, parentId: string | null): Promise<void>
  remove(ids: string[]): Promise<void>
  saveCode(fileId: string, code: string): Promise<void>
  loadWorkspace(): Promise<WorkspaceState>                         // empty state when absent
  saveWorkspace(s: WorkspaceState): Promise<void>
}
```

- [ ] **Step 1: Write the failing tests**

```ts
const s = { exists: false, fromCache: false, pendingWrites: false }
expect(toContentState(s)).toEqual({ state: 'missing' })
expect(toContentState({ ...s, fromCache: true })).toEqual({ state: 'unavailable' })
expect(toContentState({ ...s, exists: true, code: '', fromCache: true })).toEqual({ state: 'loaded', code: '', pendingWrites: false })
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement storage.** Use the spec's paths.
  - Initialise Firestore with `persistentLocalCache` and `persistentMultipleTabManager`.
  - `createFile` writes the node and an empty content document in one batch.
  - `saveCode` uses `updateDoc`, so it can never recreate a deleted file.
  - `remove` deletes nodes and contents in batches of 250 IDs.
  - `watchContent` sets `includeMetadataChanges: true`.
- [ ] **Step 4: Write `firestore.rules`** and point `firebase.json` at it

```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    function allowed() {
      return request.auth != null
        && exists(/databases/$(db)/documents/config/access)
        && request.auth.uid in get(/databases/$(db)/documents/config/access).data.uids;
    }
    match /users/{uid}/{doc=**} {
      allow read, write: if allowed() && request.auth.uid == uid;
    }
  }
}
```

- [ ] **Step 5: Build the gate screens.** `App` shows one of:
  - No configuration: "Firebase is not configured. See README."
  - Signed out: "Sign in with Google".
  - `permission-denied`: "This account does not have access. Your user ID:" with the UID and a copy button.
  - Otherwise: a placeholder workspace.

  `.env.example` lists `VITE_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_APP_ID`.
- [ ] **Step 6: Run** `npm test; npm run typecheck; npm run test:e2e`. Expected: PASS. With no `.env.local`, `/` shows the configuration notice.
- [ ] **Step 7: Commit** `feat: add sign-in and storage`

---

### Task 7: File sidebar

**Files:**
- Create: `src/ui/{Workspace,Sidebar,MoveDialog,ConfirmDialog}.tsx`, `src/ui/styles.css`
- Modify: `src/ui/App.tsx`
- Test: `src/ui/Sidebar.test.tsx` (jsdom, Testing Library; widen the Vitest glob to `.tsx`)

**Interfaces:**
- Consumes: `tree.ts` (Task 1), storage (Task 6).
- Produces:

```ts
export function Sidebar(p: {
  nodes: TreeNode[]; openFileId: string | null; expanded: Set<string>
  onToggle(id: string): void; onOpen(id: string): void
  onCreate(parentId: string | null, type: NodeType, name: string): void
  onRename(id: string, name: string): void
  onMove(id: string, parentId: string | null): void
  onDelete(ids: string[]): void
}): JSX.Element
```

- [ ] **Step 1: Write the failing tests**
  - Children of a collapsed folder are absent; clicking the folder calls `onToggle`.
  - Clicking a file calls `onOpen` with its ID.
  - With a folder selected, New file then `x.py` and Enter calls `onCreate(folderId, 'file', 'x.py')`.
  - Entering a duplicate name shows `That name is already used here.` and does not call `onCreate`.
  - Escape cancels naming.
  - The move dialog lists only destinations where `canMove` is true.
  - Deleting a folder calls `onDelete` with every descendant ID, only after confirming.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Each row has a menu: Rename, Move to..., Delete. New items go in the selected folder, or beside the selected file. `Workspace` connects the sidebar to storage, opens newly created files, and calls `autosaver.discard` (Task 2) before deleting.
- [ ] **Step 4: Run** `npm test; npm run typecheck`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: add file sidebar`

---

### Task 8: Editor, output, and resume

**Files:**
- Create: `src/ui/{EditorPane,OutputPane,Toolbar}.tsx`, `src/ui/monacoSetup.ts`, `src/ui/shouldApplyRemote.ts`
- Modify: `src/ui/Workspace.tsx`, `src/ui/styles.css`
- Test: `src/ui/shouldApplyRemote.test.ts`, `src/ui/OutputPane.test.tsx`, `src/ui/Workspace.test.tsx`

**Interfaces:**
- Consumes: the autosaver (Task 2), `useRunner` (Task 5), storage (Task 6), `Workspace` (Task 7).
- Produces: `shouldApplyRemote(p: { remote: ContentState; current: string; unsaved: boolean }): boolean`

- [ ] **Step 1: Write the failing tests**

```ts
const remote = { state: 'loaded', code: 'new', pendingWrites: false } as const
expect(shouldApplyRemote({ remote, current: 'old', unsaved: false })).toBe(true)
expect(shouldApplyRemote({ remote, current: 'old', unsaved: true })).toBe(false)
expect(shouldApplyRemote({ remote, current: 'new', unsaved: false })).toBe(false)
expect(shouldApplyRemote({ remote: { ...remote, pendingWrites: true }, current: 'old', unsaved: false })).toBe(false)
expect(shouldApplyRemote({ remote: { state: 'unavailable' }, current: 'old', unsaved: false })).toBe(false)
```

  `OutputPane`: the line `<b>x</b>` appears as literal text; outcomes read `Finished in 12 ms`, `Stopped`, `Stopped after 10 seconds`, and `Line 3: boom`.

  `Workspace`, with fake storage and Monaco mocked as a textarea:
  - Open A, then B; deliver B's content, then A's late content. The editor shows B's code.
  - Type in A and switch to B at once. `saveCode` receives A's ID with A's code.
  - `unavailable` content shows "This file is not available offline." with no editor.
  - A saved workspace reopens its file and folders; a deleted `openFileId` shows "Choose or create a file."

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement the editor.** Bundle Monaco and its workers instead of loading from a CDN. Keep one live model at a time. TypeScript options: `target` and `module` ESNext, `lib: ['esnext']`, `moduleDetection: 3`, plus an extra lib declaring `console` and timers. This stops names in one file clashing with browser globals.
- [ ] **Step 4: Implement the workspace.**
  - Status label: `Offline` when the browser is offline, otherwise `Saving`, `Saved` or `Error`.
  - Flush autosave on `Ctrl/Cmd+S`, file switch, tab hidden, and sign-out.
  - Save workspace state one second after the file, folders, cursor or scroll changes. Start saving only after the first load, so an empty state never overwrites the stored one.
  - Run uses the editor's current text. Run and Stop follow the run state, and starting a run clears the output.
- [ ] **Step 5: Run** `npm test; npm run typecheck; npm run build`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: add editor, output and resume`

---

### Task 9: Deployment

**Files:**
- Create: `vercel.json`, `README.md`

- [ ] **Step 1: Write `vercel.json`**

```json
{
  "framework": "vite",
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "headers": [
    { "source": "/runner.html", "headers": [{ "key": "Content-Security-Policy", "value": "sandbox allow-scripts" }] },
    { "source": "/pyodide/(.*)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }] }
  ]
}
```

- [ ] **Step 2: Write `README.md`:** local commands, then the spec's five user setup steps with exact console locations, including `npx firebase-tools deploy --only firestore:rules`.
- [ ] **Step 3: Run everything:** `npm test; npm run typecheck; npm run build; npm run test:e2e`. Expected: PASS.
- [ ] **Step 4: Commit** `docs: add setup and deployment`
- [ ] **Step 5: User completes Firebase setup.** Deploying to Vercel is outward-facing, so ask before doing it.
- [ ] **Step 6: Manual check, locally and then on Vercel**
  - Sign in. Before adding the UID, the access notice appears; afterwards, the workspace does.
  - Create nested folders and one file of each type. Run all three.
  - Stop an endless loop; let another reach 10 seconds.
  - Reload: same file, cursor, scroll and folders.
  - Edit offline, reload, reconnect: the edit is kept.
  - Run Python twice across a reload: the second load uses the cache.
