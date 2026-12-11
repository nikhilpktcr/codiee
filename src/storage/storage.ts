import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocsFromServer,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  waitForPendingWrites,
  writeBatch,
  type Firestore,
  type FirestoreError,
} from 'firebase/firestore'
import type { NodeType, TreeNode, WorkspaceState } from '../types'

export type ContentState =
  | { state: 'loaded'; code: string; pendingWrites: boolean }
  /** Offline, and never opened on this device. */
  | { state: 'unavailable' }
  | { state: 'missing' }

export function toContentState(s: {
  exists: boolean
  code?: string
  fromCache: boolean
  pendingWrites: boolean
}): ContentState {
  if (s.exists) return { state: 'loaded', code: s.code ?? '', pendingWrites: s.pendingWrites }
  return { state: s.fromCache ? 'unavailable' : 'missing' }
}

export type Storage = ReturnType<typeof createStorage>

/** All Firestore access. Write promises do not resolve while offline, so do not wait for them. */
export function createStorage(db: Firestore, uid: string) {
  const nodes = collection(db, 'users', uid, 'nodes')
  const node = (id: string) => doc(nodes, id)
  const content = (id: string) => doc(db, 'users', uid, 'contents', id)
  const contents = collection(db, 'users', uid, 'contents')
  const profile = doc(db, 'users', uid, 'profile', 'details')
  const workspace = doc(db, 'users', uid, 'state', 'workspace')

  function create(type: NodeType, parentId: string | null, name: string) {
    const ref = doc(nodes)
    const now = serverTimestamp()
    const batch = writeBatch(db)
    batch.set(ref, { type, name: name.trim(), parentId, createdAt: now, updatedAt: now })
    if (type === 'file') batch.set(content(ref.id), { code: '', updatedAt: now })
    return { id: ref.id, saved: batch.commit() }
  }

  return {
    watchNodes: (cb: (nodes: TreeNode[]) => void, onError: (e: FirestoreError) => void) =>
      onSnapshot(
        nodes,
        (snap) =>
          cb(
            snap.docs.map((d) => {
              const { type, name, parentId } = d.data()
              return { id: d.id, type, name, parentId } as TreeNode
            }),
          ),
        onError,
      ),

    watchContent: (
      fileId: string,
      cb: (content: ContentState) => void,
      onError: (e: FirestoreError) => void,
    ) =>
      onSnapshot(
        content(fileId),
        { includeMetadataChanges: true },
        (snap) =>
          cb(
            toContentState({
              exists: snap.exists(),
              code: snap.data()?.code,
              fromCache: snap.metadata.fromCache,
              pendingWrites: snap.metadata.hasPendingWrites,
            }),
          ),
        onError,
      ),

    create,

    rename: (id: string, name: string) =>
      updateDoc(node(id), { name: name.trim(), updatedAt: serverTimestamp() }),

    move: (id: string, parentId: string | null) =>
      updateDoc(node(id), { parentId, updatedAt: serverTimestamp() }),

    async remove(ids: string[]) {
      const commits: Promise<void>[] = []
      // A batch holds 500 writes, and each item needs two.
      for (let i = 0; i < ids.length; i += 250) {
        const batch = writeBatch(db)
        for (const id of ids.slice(i, i + 250)) {
          batch.delete(node(id))
          batch.delete(content(id))
        }
        commits.push(batch.commit())
      }
      await Promise.all(commits)
    },

    // updateDoc fails on a deleted file, where setDoc would bring it back.
    saveCode: (fileId: string, code: string) =>
      updateDoc(content(fileId), { code, updatedAt: serverTimestamp() }),

    async loadWorkspace(): Promise<WorkspaceState> {
      const data = (await getDoc(workspace)).data()
      return {
        openFileId: data?.openFileId ?? null,
        expandedFolderIds: data?.expandedFolderIds ?? [],
        cursors: data?.cursors ?? {},
      }
    },

    async loadPhone(): Promise<string> {
      return (await getDoc(profile)).data()?.phone ?? ''
    },

    savePhone: (phone: string | null) =>
      phone ? setDoc(profile, { phone, updatedAt: serverTimestamp() }) : deleteDoc(profile),

    /** Deletes all of this person's data. Needs a connection, so that none is missed. */
    async deleteEverything() {
      const found = await Promise.all([getDocsFromServer(nodes), getDocsFromServer(contents)])
      const refs = [...found.flatMap((s) => s.docs.map((d) => d.ref)), workspace, profile]
      for (let i = 0; i < refs.length; i += 500) {
        const batch = writeBatch(db)
        refs.slice(i, i + 500).forEach((ref) => batch.delete(ref))
        await batch.commit()
      }
    },

    /** Resolves when every write has reached the server. Never, while offline. */
    allSaved: () => waitForPendingWrites(db),

    saveWorkspace: (state: WorkspaceState) => setDoc(workspace, state),
  }
}
