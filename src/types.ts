export type Language = 'js' | 'ts' | 'py'
export type NodeType = 'folder' | 'file'

export interface TreeNode {
  id: string
  type: NodeType
  name: string
  parentId: string | null
}

export interface TreeItem extends TreeNode {
  children: TreeItem[]
}

export interface CursorState {
  line: number
  column: number
  scrollTop: number
}

export interface WorkspaceState {
  openFileId: string | null
  expandedFolderIds: string[]
  cursors: Record<string, CursorState>
}
