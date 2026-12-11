import type { NodeType, TreeNode } from '../types'
import { buildTree, canMove, descendantIds, folderPath, languageOf, untitledName, validateName } from './tree'

const n = (id: string, type: NodeType, name: string, parentId: string | null = null): TreeNode => ({
  id,
  type,
  name,
  parentId,
})
const nodes = [
  n('b', 'file', 'b.py'),
  n('A', 'folder', 'arrays'),
  n('T', 'folder', 'two', 'A'),
  n('f', 'file', 'two-sum.py', 'T'),
]

test('nests, folders first', () => {
  const t = buildTree(nodes)
  expect(t.map((x) => x.id)).toEqual(['A', 'b'])
  expect(t[0].children[0].children[0].id).toBe('f')
})

test('sorts names ignoring case', () => {
  const t = buildTree([n('1', 'file', 'b.js'), n('2', 'file', 'A.js'), n('3', 'file', 'C.js')])
  expect(t.map((x) => x.name)).toEqual(['A.js', 'b.js', 'C.js'])
})

test('orphan is shown at root', () => {
  expect(buildTree([n('x', 'file', 'x.js', 'gone')])[0].id).toBe('x')
})

test('language comes from the extension', () => {
  expect(languageOf('a.b.TS')).toBe('ts')
  expect(languageOf('a.js')).toBe('js')
  expect(languageOf('a.py')).toBe('py')
  expect(languageOf('a.txt')).toBeNull()
})

test('names are validated', () => {
  expect(validateName(nodes, null, 'B.PY', 'file')).toBe('That name is already used here.')
  expect(validateName(nodes, null, ' b.py ', 'file')).toBe('That name is already used here.')
  expect(validateName(nodes, null, 'b.py', 'file', 'b')).toBeNull()
  expect(validateName(nodes, 'A', 'b.py', 'file')).toBeNull()
  expect(validateName(nodes, null, 'x.txt', 'file')).toBe('Use a .js, .ts or .py file name.')
  expect(validateName(nodes, null, '  ', 'folder')).toBe('Enter a name.')
})

test('moves are validated', () => {
  expect(canMove(nodes, 'A', 'T')).toBe(false)
  expect(canMove(nodes, 'A', 'A')).toBe(false)
  expect(canMove(nodes, 'f', 'b')).toBe(false)
  expect(canMove([...nodes, n('g', 'file', 'b.py', 'A')], 'b', 'A')).toBe(false)
  expect(canMove(nodes, 'f', null)).toBe(true)
})

test('descendants include the node itself', () => {
  expect(descendantIds(nodes, 'A').sort()).toEqual(['A', 'T', 'f'])
})

test('folder path', () => {
  expect(folderPath(nodes, 'f')).toEqual(['arrays', 'two'])
  expect(folderPath(nodes, 'b')).toEqual([])
})

test('folder path ends when folders contain each other', () => {
  const loop = [n('x', 'folder', 'x', 'y'), n('y', 'folder', 'y', 'x')]
  expect(folderPath(loop, 'x')).toEqual(['y'])
})

test('untitled names do not clash', () => {
  expect(untitledName([], 'py')).toBe('untitled.py')
  const taken = [n('1', 'file', 'untitled.py'), n('2', 'file', 'untitled-2.py')]
  expect(untitledName(taken, 'py')).toBe('untitled-3.py')
  expect(untitledName(taken, 'js')).toBe('untitled.js')
})

test('names have a limit', () => {
  expect(validateName([], null, 'x'.repeat(101), 'folder')).toBe('Use a shorter name.')
  expect(validateName([], null, 'x'.repeat(100), 'folder')).toBeNull()
})
