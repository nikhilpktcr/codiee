import { useEffect, useState } from 'react'
import { buildTree, descendantIds, languageOf, validateName } from '../tree/tree'
import type { NodeType, TreeItem, TreeNode } from '../types'
import { ConfirmDialog } from './ConfirmDialog'
import { ChevronIcon, FileIcon, FolderIcon } from './icons'
import { MoveDialog } from './MoveDialog'

type Naming =
  | { kind: 'create'; type: NodeType; parentId: string | null }
  | { kind: 'rename'; id: string }

export function Sidebar(p: {
  nodes: TreeNode[]
  openFileId: string | null
  expanded: Set<string>
  onToggle(id: string): void
  onOpen(id: string): void
  onCreate(parentId: string | null, type: NodeType, name: string): void
  onRename(id: string, name: string): void
  onMove(id: string, parentId: string | null): void
  onDelete(ids: string[]): void
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [naming, setNaming] = useState<Naming | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [movingId, setMovingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const find = (id: string | null) => p.nodes.find((n) => n.id === id)
  const moving = find(movingId)
  const deleting = find(deletingId)

  useEffect(() => {
    if (!menuId) return
    const close = () => setMenuId(null)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [menuId])

  function startCreate(type: NodeType) {
    const selected = find(selectedId ?? p.openFileId)
    const parentId = selected?.type === 'folder' ? selected.id : (selected?.parentId ?? null)
    for (let folder = find(parentId); folder; folder = find(folder.parentId))
      if (!p.expanded.has(folder.id)) p.onToggle(folder.id)
    setNaming({ kind: 'create', type, parentId })
  }

  const nameInput = (
    parentId: string | null,
    type: NodeType,
    onDone: (name: string) => void,
    node?: TreeNode,
  ) => (
    <NameInput
      initial={node?.name ?? ''}
      placeholder={type === 'file' ? 'name.py, .js or .ts' : 'Folder name'}
      validate={(name) => validateName(p.nodes, parentId, name, type, node?.id)}
      onDone={(name) => {
        setNaming(null)
        onDone(name)
      }}
      onCancel={() => setNaming(null)}
    />
  )

  function renderLevel(items: TreeItem[], parentId: string | null) {
    return (
      <ul>
        {naming?.kind === 'create' && naming.parentId === parentId && (
          <li>
            {nameInput(parentId, naming.type, (name) => p.onCreate(parentId, naming.type, name))}
          </li>
        )}
        {items.map(renderItem)}
      </ul>
    )
  }

  function renderItem(item: TreeItem) {
    const isFolder = item.type === 'folder'
    const open = isFolder && p.expanded.has(item.id)
    const classes = ['row']
    if (item.id === selectedId) classes.push('selected')
    if (item.id === p.openFileId) classes.push('open')

    return (
      <li key={item.id}>
        {naming?.kind === 'rename' && naming.id === item.id ? (
          nameInput(item.parentId, item.type, (name) => p.onRename(item.id, name), item)
        ) : (
          <div className={classes.join(' ')}>
            <button
              className="row-name"
              title={item.name}
              aria-expanded={isFolder ? open : undefined}
              onClick={() => {
                setSelectedId(item.id)
                if (isFolder) p.onToggle(item.id)
                else p.onOpen(item.id)
              }}
            >
              {isFolder ? (
                <span aria-hidden className={open ? 'chevron open' : 'chevron'}>
                  <ChevronIcon />
                </span>
              ) : (
                <span aria-hidden className={`badge ${languageOf(item.name)}`}>
                  {languageOf(item.name)?.toUpperCase()}
                </span>
              )}
              <span className="label">{item.name}</span>
            </button>
            <button
              className="row-menu"
              aria-label={`Actions for ${item.name}`}
              onClick={(e) => {
                e.stopPropagation()
                setMenuId(menuId === item.id ? null : item.id)
              }}
            >
              ⋯
            </button>
            {menuId === item.id && (
              <div className="menu" role="menu">
                <button role="menuitem" onClick={() => setNaming({ kind: 'rename', id: item.id })}>
                  Rename
                </button>
                <button role="menuitem" onClick={() => setMovingId(item.id)}>
                  Move to...
                </button>
                <button role="menuitem" onClick={() => setDeletingId(item.id)}>
                  Delete
                </button>
              </div>
            )}
          </div>
        )}
        {open && renderLevel(item.children, item.id)}
      </li>
    )
  }

  return (
    <nav className="sidebar" aria-label="Files">
      <div className="sidebar-actions">
        <button className="clay-button" onClick={() => startCreate('file')}>
          <FileIcon />
          New file
        </button>
        <button className="clay-button" onClick={() => startCreate('folder')}>
          <FolderIcon />
          New folder
        </button>
      </div>
      <div
        className="tree"
        onClick={(e) => {
          // Clicking empty space selects the top level.
          if (e.target === e.currentTarget) setSelectedId(null)
        }}
      >
        {renderLevel(buildTree(p.nodes), null)}
      </div>
      {moving && (
        <MoveDialog
          nodes={p.nodes}
          node={moving}
          onClose={() => setMovingId(null)}
          onMove={(parentId) => {
            setMovingId(null)
            p.onMove(moving.id, parentId)
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Delete ${deleting.name}?`}
          message={
            deleting.type === 'folder'
              ? 'Everything inside this folder will be deleted. This cannot be undone.'
              : 'This cannot be undone.'
          }
          confirmLabel="Delete"
          onClose={() => setDeletingId(null)}
          onConfirm={() => {
            setDeletingId(null)
            p.onDelete(descendantIds(p.nodes, deleting.id))
          }}
        />
      )}
    </nav>
  )
}

function NameInput(p: {
  initial: string
  placeholder: string
  validate(name: string): string | null
  onDone(name: string): void
  onCancel(): void
}) {
  const [name, setName] = useState(p.initial)
  const [error, setError] = useState<string | null>(null)

  return (
    <div className="name-input">
      <input
        autoFocus
        aria-label="Name"
        value={name}
        placeholder={p.placeholder}
        onChange={(e) => {
          setName(e.target.value)
          setError(null)
        }}
        onBlur={p.onCancel}
        onKeyDown={(e) => {
          if (e.key === 'Escape') p.onCancel()
          if (e.key !== 'Enter') return
          const problem = p.validate(name)
          if (problem) setError(problem)
          else p.onDone(name.trim())
        }}
      />
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
