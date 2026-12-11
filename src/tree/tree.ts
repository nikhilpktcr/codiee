import type { Language, NodeType, TreeItem, TreeNode } from '../types'

export function buildTree(nodes: TreeNode[]): TreeItem[] {
  const items = new Map(nodes.map((n) => [n.id, { ...n, children: [] as TreeItem[] }]))
  const roots: TreeItem[] = []
  for (const item of items.values()) {
    const parent = item.parentId === null ? undefined : items.get(item.parentId)
    ;(parent?.children ?? roots).push(item)
  }
  const sort = (list: TreeItem[]) => {
    list.sort((a, b) =>
      a.type === b.type
        ? a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
        : a.type === 'folder'
          ? -1
          : 1,
    )
    list.forEach((i) => sort(i.children))
  }
  sort(roots)
  return roots
}

export function languageOf(name: string): Language | null {
  const match = /\.(js|ts|py)$/i.exec(name.trim())
  return match ? (match[1].toLowerCase() as Language) : null
}

const isTaken = (nodes: TreeNode[], parentId: string | null, name: string, selfId?: string) =>
  nodes.some(
    (n) =>
      n.id !== selfId &&
      n.parentId === parentId &&
      n.name.trim().toLowerCase() === name.trim().toLowerCase(),
  )

/** Returns the problem to show the user, or null when the name is fine. */
export function validateName(
  nodes: TreeNode[],
  parentId: string | null,
  name: string,
  type: NodeType,
  selfId?: string,
): string | null {
  if (!name.trim()) return 'Enter a name.'
  if (name.trim().length > 100) return 'Use a shorter name.' // firestore.rules has the same limit.
  if (type === 'file' && !languageOf(name)) return 'Use a .js, .ts or .py file name.'
  if (isTaken(nodes, parentId, name, selfId)) return 'That name is already used here.'
  return null
}

export function canMove(nodes: TreeNode[], id: string, newParentId: string | null): boolean {
  const node = nodes.find((n) => n.id === id)
  if (!node) return false
  if (newParentId !== null) {
    const parent = nodes.find((n) => n.id === newParentId)
    if (parent?.type !== 'folder') return false
    if (descendantIds(nodes, id).includes(newParentId)) return false
  }
  return !isTaken(nodes, newParentId, node.name, id)
}

/** The node's own ID, followed by everything inside it. */
export function descendantIds(nodes: TreeNode[], id: string): string[] {
  const ids = [id]
  for (let i = 0; i < ids.length; i++) {
    for (const n of nodes) if (n.parentId === ids[i] && !ids.includes(n.id)) ids.push(n.id)
  }
  return ids
}

/** Names of the folders around a node, outermost first. */
export function folderPath(nodes: TreeNode[], id: string): string[] {
  const path: string[] = []
  const seen = new Set([id])
  let parentId = nodes.find((n) => n.id === id)?.parentId
  while (parentId && !seen.has(parentId)) {
    seen.add(parentId)
    const parent = nodes.find((n) => n.id === parentId)
    if (parent) path.unshift(parent.name)
    parentId = parent?.parentId
  }
  return path
}

/** An unused name for a new file at the top level. */
export function untitledName(nodes: TreeNode[], language: Language): string {
  let name = `untitled.${language}`
  for (let i = 2; isTaken(nodes, null, name); i++) name = `untitled-${i}.${language}`
  return name
}
