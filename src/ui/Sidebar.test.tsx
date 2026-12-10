// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { TreeNode } from '../types'
import { Sidebar } from './Sidebar'

const nodes: TreeNode[] = [
  { id: 'A', type: 'folder', name: 'arrays', parentId: null },
  { id: 'T', type: 'folder', name: 'two', parentId: 'A' },
  { id: 'f', type: 'file', name: 'two-sum.py', parentId: 'T' },
  { id: 'b', type: 'file', name: 'b.py', parentId: null },
]
const fns = {
  onToggle: vi.fn(),
  onOpen: vi.fn(),
  onCreate: vi.fn(),
  onRename: vi.fn(),
  onMove: vi.fn(),
  onDelete: vi.fn(),
}
const user = userEvent.setup()

const show = (expanded: string[] = []) =>
  render(<Sidebar nodes={nodes} openFileId={null} expanded={new Set(expanded)} {...fns} />)
const row = (name: string) => screen.getByRole('button', { name })
const action = async (name: string, item: string) => {
  await user.click(screen.getByRole('button', { name: `Actions for ${name}` }))
  await user.click(screen.getByRole('menuitem', { name: item }))
}

beforeEach(() => Object.values(fns).forEach((f) => f.mockReset()))

test('hides what is inside a collapsed folder', async () => {
  show()
  expect(screen.queryByText('two')).toBeNull()
  await user.click(row('arrays'))
  expect(fns.onToggle).toHaveBeenCalledWith('A')
})

test('shows what is inside an expanded folder', () => {
  show(['A', 'T'])
  expect(row('two-sum.py')).toBeTruthy()
})

test('opens a file', async () => {
  show()
  await user.click(row('b.py'))
  expect(fns.onOpen).toHaveBeenCalledWith('b')
})

test('creates a file in the selected folder', async () => {
  show(['A', 'T'])
  await user.click(row('two'))
  await user.click(row('New file'))
  await user.type(screen.getByRole('textbox'), 'x.py{Enter}')
  expect(fns.onCreate).toHaveBeenCalledWith('T', 'file', 'x.py')
  expect(screen.queryByRole('textbox')).toBeNull()
})

test('expands a collapsed folder when creating inside it', async () => {
  show()
  await user.click(row('arrays'))
  fns.onToggle.mockReset()
  await user.click(row('New file'))
  expect(fns.onToggle).toHaveBeenCalledWith('A')
})

test('expands every folder around a new file', async () => {
  render(<Sidebar nodes={nodes} openFileId="f" expanded={new Set()} {...fns} />)
  await user.click(row('New file'))
  expect(fns.onToggle.mock.calls.flat().sort()).toEqual(['A', 'T'])
})

test('creates a folder beside the selected file', async () => {
  show(['A', 'T'])
  await user.click(row('two-sum.py'))
  await user.click(row('New folder'))
  await user.type(screen.getByRole('textbox'), 'more{Enter}')
  expect(fns.onCreate).toHaveBeenCalledWith('T', 'folder', 'more')
})

test('creates at the top level when nothing is selected', async () => {
  show()
  await user.click(row('New file'))
  await user.type(screen.getByRole('textbox'), 'x.ts{Enter}')
  expect(fns.onCreate).toHaveBeenCalledWith(null, 'file', 'x.ts')
})

test('rejects a name already in use', async () => {
  show()
  await user.click(row('New file'))
  await user.type(screen.getByRole('textbox'), 'b.py{Enter}')
  expect(screen.getByRole('alert').textContent).toBe('That name is already used here.')
  expect(fns.onCreate).not.toHaveBeenCalled()
})

test('Escape cancels naming', async () => {
  show()
  await user.click(row('New file'))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('textbox')).toBeNull()
})

test('renames', async () => {
  show()
  await action('b.py', 'Rename')
  await user.clear(screen.getByRole('textbox'))
  await user.type(screen.getByRole('textbox'), 'c.js{Enter}')
  expect(fns.onRename).toHaveBeenCalledWith('b', 'c.js')
})

test('offers only valid places to move to', async () => {
  show()
  await action('arrays', 'Move to...')
  expect(within(screen.getByRole('dialog')).queryByText('arrays / two')).toBeNull()
})

test('moves', async () => {
  show()
  await action('b.py', 'Move to...')
  await user.click(screen.getByRole('button', { name: 'arrays / two' }))
  expect(fns.onMove).toHaveBeenCalledWith('b', 'T')
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('deletes a folder and everything inside, after confirming', async () => {
  show()
  await action('arrays', 'Delete')
  expect(fns.onDelete).not.toHaveBeenCalled()
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }))
  expect(fns.onDelete.mock.calls[0][0].sort()).toEqual(['A', 'T', 'f'])
})

test('cancelling keeps the folder', async () => {
  show()
  await action('arrays', 'Delete')
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(fns.onDelete).not.toHaveBeenCalled()
  expect(screen.queryByRole('dialog')).toBeNull()
})
