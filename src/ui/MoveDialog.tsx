import { buildTree, canMove } from '../tree/tree'
import type { TreeItem, TreeNode } from '../types'
import { Dialog } from './Dialog'

export function MoveDialog(p: {
  nodes: TreeNode[]
  node: TreeNode
  onMove(parentId: string | null): void
  onClose(): void
}) {
  const places: { id: string | null; label: string }[] = [{ id: null, label: 'Top level' }]
  const visit = (items: TreeItem[], path: string[]) => {
    for (const item of items) {
      if (item.type !== 'folder') continue
      const here = [...path, item.name]
      places.push({ id: item.id, label: here.join(' / ') })
      visit(item.children, here)
    }
  }
  visit(buildTree(p.nodes), [])
  const valid = places.filter(
    (place) => place.id !== p.node.parentId && canMove(p.nodes, p.node.id, place.id),
  )

  return (
    <Dialog title={`Move ${p.node.name}`} onClose={p.onClose}>
      {valid.length === 0 && <p>There is nowhere to move this.</p>}
      <div className="places">
        {valid.map((place) => (
          <button
            className="clay-button"
            key={place.id ?? ''}
            onClick={() => p.onMove(place.id)}
          >
            {place.label}
          </button>
        ))}
      </div>
      <div className="dialog-actions">
        <button className="clay-button" onClick={p.onClose}>
          Cancel
        </button>
      </div>
    </Dialog>
  )
}
