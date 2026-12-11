// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ContentState, Storage } from '../storage/storage'
import type { TreeNode, WorkspaceState } from '../types'
import { Workspace } from './Workspace'

vi.mock('./EditorPane', () => ({
  default: (p: { code: string; onChange(c: string): void }) => (
    <textarea aria-label="Code" value={p.code} onChange={(e) => p.onChange(e.target.value)} />
  ),
}))

const run = vi.fn()
vi.mock('../runners/RunnerFrame', () => ({
  useRunner: () => ({ client: { run, stop: vi.fn(), receive: vi.fn() }, frame: null }),
}))

const nodes: TreeNode[] = [
  { id: 'D', type: 'folder', name: 'dir', parentId: null },
  { id: 'a', type: 'file', name: 'a.py', parentId: null },
  { id: 'b', type: 'file', name: 'b.js', parentId: null },
  { id: 'c', type: 'file', name: 'c.js', parentId: 'D' },
]
const empty: WorkspaceState = { openFileId: null, expandedFolderIds: [], cursors: {} }
const loaded = (code: string): ContentState => ({ state: 'loaded', code, pendingWrites: false })

function setup(saved: WorkspaceState | Error = empty) {
  const listeners: Record<string, (c: ContentState) => void> = {}
  let emitNodes: (n: TreeNode[]) => void = () => {}
  const storage = {
    watchNodes: vi.fn((cb) => {
      emitNodes = cb
      cb(nodes)
      return () => {}
    }),
    // Deliberately keeps delivering after unsubscribe, like a late network reply.
    watchContent: vi.fn((id, cb) => {
      listeners[id] = cb
      return () => {}
    }),
    create: vi.fn(() => ({ id: 'new', saved: Promise.resolve() })),
    rename: vi.fn().mockResolvedValue(undefined),
    move: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn().mockResolvedValue(undefined),
    saveCode: vi.fn().mockResolvedValue(undefined),
    loadWorkspace: vi.fn(() =>
      saved instanceof Error ? Promise.reject(saved) : Promise.resolve(saved),
    ),
    saveWorkspace: vi.fn().mockResolvedValue(undefined),
    loadPhone: vi.fn().mockResolvedValue(''),
    savePhone: vi.fn().mockResolvedValue(undefined),
    deleteEverything: vi.fn().mockResolvedValue(undefined),
    allSaved: vi.fn().mockResolvedValue(undefined),
  }
  const onSignOut = vi.fn().mockResolvedValue(undefined)
  const account = {
    name: 'Ada',
    email: 'ada@example.com',
    photo: null,
    confirmIdentity: vi.fn().mockResolvedValue(undefined),
    remove: vi.fn().mockResolvedValue(undefined),
  }
  render(
    <Workspace
      storage={storage as unknown as Storage}
      account={account}
      onDenied={vi.fn()}
      onSignOut={onSignOut}
    />,
  )
  return {
    storage,
    onSignOut,
    account,
    deliver: (id: string, c: ContentState) => act(async () => listeners[id](c)),
    emitNodes: (n: TreeNode[]) => act(async () => emitNodes(n)),
  }
}

const tick = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const click = async (name: string) => {
  await act(async () => fireEvent.click(screen.getByRole('button', { name })))
}
const editor = () => screen.getByLabelText('Code') as HTMLTextAreaElement
const type = (code: string) => fireEvent.change(editor(), { target: { value: code } })

beforeEach(() => {
  vi.useFakeTimers()
  run.mockReset()
})
afterEach(() => vi.useRealTimers())

test('a late reply for another file is ignored', async () => {
  const { deliver } = setup()
  await tick(0)
  await click('a.py')
  await click('b.js')
  await deliver('b', loaded('B'))
  await deliver('a', loaded('A'))
  expect(editor().value).toBe('B')
})

test('switching files saves the edited file at once', async () => {
  const { deliver, storage } = setup()
  await tick(0)
  await click('a.py')
  await deliver('a', loaded('A'))
  type('A2')
  await click('b.js')
  expect(storage.saveCode.mock.calls).toEqual([['a', 'A2']])
})

test('autosaves', async () => {
  const { deliver, storage } = setup()
  await tick(0)
  await click('a.py')
  await deliver('a', loaded('A'))
  type('A2')
  expect(screen.getByText('Saving')).toBeTruthy()
  await tick(1000)
  expect(storage.saveCode.mock.calls).toEqual([['a', 'A2']])
  expect(screen.getByText('Saved')).toBeTruthy()
})

test('Ctrl+S saves at once', async () => {
  const { deliver, storage } = setup()
  await tick(0)
  await click('a.py')
  await deliver('a', loaded('A'))
  type('A2')
  fireEvent.keyDown(window, { key: 's', ctrlKey: true })
  expect(storage.saveCode).toHaveBeenCalledWith('a', 'A2')
})

test('code that failed to save is still there on returning to the file', async () => {
  const { deliver, storage } = setup()
  await tick(0)
  await click('a.py')
  await deliver('a', loaded('A'))
  storage.saveCode.mockRejectedValue(new Error('x'))
  type('A2')
  await click('b.js')
  await click('a.py')
  await deliver('a', loaded('A'))
  expect(editor().value).toBe('A2')
})

test('a change from another device appears', async () => {
  const { deliver } = setup()
  await tick(0)
  await click('a.py')
  await deliver('a', loaded('A'))
  await deliver('a', loaded('remote'))
  expect(editor().value).toBe('remote')
})

test('a file not available offline cannot be edited', async () => {
  const { deliver } = setup()
  await tick(0)
  await click('a.py')
  await deliver('a', { state: 'unavailable' })
  expect(screen.getByText('This file is not available offline.')).toBeTruthy()
  expect(screen.queryByLabelText('Code')).toBeNull()
})

test('resumes the file and folders', async () => {
  const { deliver } = setup({ openFileId: 'c', expandedFolderIds: ['D'], cursors: {} })
  await tick(0)
  await deliver('c', loaded('C'))
  expect(editor().value).toBe('C')
  expect(screen.getByRole('button', { name: 'c.js' })).toBeTruthy()
})

test('a deleted file is not reopened', async () => {
  setup({ ...empty, openFileId: 'gone' })
  await tick(0)
  expect(screen.getByText('Choose or create a file.')).toBeTruthy()
})

test('remembers the open file and folders', async () => {
  const { storage } = setup()
  await tick(0)
  await click('dir')
  await click('a.py')
  await tick(1000)
  expect(storage.saveWorkspace).toHaveBeenLastCalledWith({
    openFileId: 'a',
    expandedFolderIds: ['D'],
    cursors: {},
  })
})

test('never overwrites saved state that could not be loaded', async () => {
  const { storage } = setup(new Error('offline'))
  await tick(0)
  await click('a.py')
  await tick(5000)
  expect(storage.saveWorkspace).not.toHaveBeenCalled()
})

test('deleting a file with unsaved edits does not save it', async () => {
  const { deliver, storage } = setup()
  await tick(0)
  await click('a.py')
  await deliver('a', loaded('A'))
  type('A2')
  await click('Actions for a.py')
  await act(async () => fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' })))
  await click('Delete')
  await tick(5000)
  expect(storage.remove).toHaveBeenCalledWith(['a'])
  expect(storage.saveCode).not.toHaveBeenCalled()
})

test('opens a file as soon as it is created', async () => {
  const { storage, emitNodes, deliver } = setup()
  await tick(0)
  await click('New file')
  const input = screen.getByRole('textbox', { name: 'Name' })
  fireEvent.change(input, { target: { value: 'n.js' } })
  await act(async () => fireEvent.keyDown(input, { key: 'Enter' }))
  expect(storage.create).toHaveBeenCalledWith('file', null, 'n.js')
  await emitNodes([...nodes, { id: 'new', type: 'file', name: 'n.js', parentId: null }])
  await deliver('new', loaded(''))
  expect(editor().value).toBe('')
})

test('runs the current code', async () => {
  const { deliver } = setup()
  await tick(0)
  await click('a.py')
  await deliver('a', loaded('A'))
  type('A2')
  await click('Run')
  expect(run).toHaveBeenCalledWith('py', 'A2', expect.anything())
})

test('signing out saves first', async () => {
  const { deliver, storage, onSignOut } = setup()
  await tick(0)
  await click('a.py')
  await deliver('a', loaded('A'))
  type('A2')
  await click('Sign out')
  expect(storage.saveCode).toHaveBeenCalledWith('a', 'A2')
  expect(onSignOut).toHaveBeenCalled()
})

test('signing out waits for saves to reach the server', async () => {
  const { storage, onSignOut } = setup()
  await tick(0)
  let finish!: () => void
  storage.allSaved.mockReturnValue(new Promise<void>((r) => (finish = r)))
  await click('Sign out')
  expect(onSignOut).not.toHaveBeenCalled()
  await act(async () => finish())
  expect(onSignOut).toHaveBeenCalled()
})

test('signing out while offline asks first', async () => {
  const { storage, onSignOut } = setup()
  await tick(0)
  storage.allSaved.mockReturnValue(new Promise(() => {}))
  await click('Sign out')
  await tick(3000)
  expect(onSignOut).not.toHaveBeenCalled()
  await click('Sign out anyway')
  expect(onSignOut).toHaveBeenCalled()
})

test('signing out after a failed save asks first', async () => {
  const { deliver, storage, onSignOut } = setup()
  await tick(0)
  await click('a.py')
  await deliver('a', loaded('A'))
  storage.saveCode.mockRejectedValue(new Error('x'))
  type('A2')
  await click('Sign out')
  expect(onSignOut).not.toHaveBeenCalled()
  expect(screen.getByRole('dialog')).toBeTruthy()
})

test('warns before closing the page only when a save has failed', async () => {
  const { deliver, storage } = setup()
  const close = () => {
    const e = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(e)
    return e.defaultPrevented
  }
  await tick(0)
  await click('a.py')
  await deliver('a', loaded('A'))
  type('A2')
  await tick(1000)
  expect(close()).toBe(false)
  storage.saveCode.mockRejectedValue(new Error('x'))
  type('A3')
  await tick(1000)
  expect(close()).toBe(true)
})

test('explains a failed save, even when offline', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const { deliver, storage } = setup()
  await tick(0)
  await click('a.py')
  await deliver('a', loaded('A'))
  storage.saveCode.mockRejectedValue(Object.assign(new Error('x'), { code: 'not-found' }))
  type('A2')
  await tick(1000)
  expect(screen.getByText('Error')).toBeTruthy()
  expect(screen.getByRole('alert').textContent).toContain('Could not save your code. not-found')
  vi.restoreAllMocks()
})

test('reports a change that could not be saved', async () => {
  const { storage } = setup()
  await tick(0)
  storage.remove.mockRejectedValue(new Error('denied'))
  await click('Actions for a.py')
  await act(async () => fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' })))
  await click('Delete')
  await tick(0)
  expect(screen.getByRole('alert').textContent).toContain('Could not save that change.')
})

test('starts a file from the start screen', async () => {
  const { storage } = setup()
  await tick(0)
  await click('New Python file')
  expect(storage.create).toHaveBeenCalledWith('file', null, 'untitled.py')
})

test('shows where the file is', async () => {
  const { deliver } = setup({ openFileId: 'c', expandedFolderIds: [], cursors: {} })
  await tick(0)
  await deliver('c', loaded('C'))
  expect(screen.getByRole('main').textContent).toContain('dir / c.js')
})

test('hides and shows the files', async () => {
  setup()
  await tick(0)
  await click('Hide files')
  expect(screen.queryByRole('navigation', { name: 'Files' })).toBeNull()
  await click('Show files')
  expect(screen.getByRole('navigation', { name: 'Files' })).toBeTruthy()
})

describe('on a small screen', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))
  })
  afterEach(() => vi.unstubAllGlobals())
  const current = () => screen.getByRole('button', { current: 'page' }).textContent

  test('starts with the files, and opens code when a file is chosen', async () => {
    setup()
    await tick(0)
    expect(current()).toBe('Files')
    await click('a.py')
    expect(current()).toBe('Code')
  })

  test('starts with the code when resuming', async () => {
    setup({ openFileId: 'a', expandedFolderIds: [], cursors: {} })
    await tick(0)
    expect(current()).toBe('Code')
  })

  test('shows output when code runs', async () => {
    const { deliver } = setup()
    await tick(0)
    await click('a.py')
    await deliver('a', loaded('A'))
    await click('Run')
    expect(current()).toBe('Output')
  })

  test('shows files even if they were hidden on a large screen', async () => {
    localStorage.setItem('codiee.layout', JSON.stringify({ sidebarHidden: true }))
    setup()
    await tick(0)
    expect(screen.getByRole('navigation', { name: 'Files' })).toBeTruthy()
    localStorage.clear()
  })
})

describe('account', () => {
  const phone = () => screen.getByLabelText('Phone number (optional)') as HTMLInputElement
  const set = (el: HTMLElement, value: string) => fireEvent.change(el, { target: { value } })
  const openAccount = async (prepare?: (s: ReturnType<typeof setup>) => void) => {
    const s = setup()
    prepare?.(s)
    await tick(0)
    await click('Account')
    await tick(0)
    return s
  }
  const confirmDelete = async () => {
    await click('Delete account')
    set(screen.getByLabelText('Type delete to confirm'), 'delete')
    await click('Delete everything')
    await tick(0)
  }

  test('shows and changes the phone number', async () => {
    const { storage } = await openAccount((s) => s.storage.loadPhone.mockResolvedValue('+919876543210'))
    expect(phone().value).toBe('+919876543210')
    set(phone(), '+1 415 555 0132')
    await click('Save phone number')
    expect(storage.savePhone).toHaveBeenCalledWith('+14155550132')
    expect(screen.getByText('Phone number saved.')).toBeTruthy()
  })

  test('explains a wrong phone number', async () => {
    const { storage } = await openAccount()
    set(phone(), '98765')
    await click('Save phone number')
    expect(storage.savePhone).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('country code')
  })

  test('removes the phone number when left empty', async () => {
    const { storage } = await openAccount((s) => s.storage.loadPhone.mockResolvedValue('+919876543210'))
    set(phone(), '')
    await click('Save phone number')
    expect(storage.savePhone).toHaveBeenCalledWith(null)
    expect(screen.getByText('Phone number removed.')).toBeTruthy()
  })

  test('a phone number that could not be loaded cannot be overwritten', async () => {
    await openAccount((s) => s.storage.loadPhone.mockRejectedValue(new Error('offline')))
    expect(phone().disabled).toBe(true)
    expect(screen.getByRole('alert').textContent).toContain('Could not load')
  })

  test('deleting needs the word typed', async () => {
    const { account } = await openAccount()
    await click('Delete account')
    expect((screen.getByRole('button', { name: 'Delete everything' }) as HTMLButtonElement).disabled).toBe(true)
    expect(account.confirmIdentity).not.toHaveBeenCalled()
  })

  test('deletes files before the account', async () => {
    const { account, storage } = await openAccount()
    await confirmDelete()
    const order = [account.confirmIdentity, storage.deleteEverything, account.remove].map(
      (f) => f.mock.invocationCallOrder[0],
    )
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(account.remove).toHaveBeenCalledTimes(1)
  })

  test('deletes nothing if the sign-in check fails', async () => {
    const { account, storage } = await openAccount((s) =>
      s.account.confirmIdentity.mockRejectedValue({ code: 'auth/user-mismatch' }),
    )
    await confirmDelete()
    expect(storage.deleteEverything).not.toHaveBeenCalled()
    expect(account.remove).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('Nothing was deleted')
  })

  test('keeps the account if files could not be deleted', async () => {
    const { account } = await openAccount((s) =>
      s.storage.deleteEverything.mockRejectedValue({ code: 'unavailable' }),
    )
    await confirmDelete()
    expect(account.remove).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toContain('may not have been deleted')
  })

  test('saves nothing after deleting', async () => {
    const { deliver, storage } = setup()
    await tick(0)
    await click('a.py')
    await deliver('a', loaded('A'))
    type('A2')
    await click('Account')
    await tick(0)
    storage.saveCode.mockClear()
    storage.saveWorkspace.mockClear()
    await confirmDelete()
    await tick(5000)
    window.dispatchEvent(new Event('pagehide'))
    expect(storage.saveCode).not.toHaveBeenCalled()
    expect(storage.saveWorkspace).not.toHaveBeenCalled()
  })
})
