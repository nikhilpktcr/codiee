import { useCallback, useEffect, useRef, useState } from 'react'
import { createAutosaver, type SaveStatus } from '../autosave/autosave'
import type { OutputLine } from '../runners/protocol'
import type { RunOutcome } from '../runners/runClient'
import { useRunner } from '../runners/RunnerFrame'
import type { Storage } from '../storage/storage'
import { languageOf } from '../tree/tree'
import type { CursorState, TreeNode } from '../types'
import { ConfirmDialog } from './ConfirmDialog'
import EditorPane from './EditorPane'
import { OutputPane, type RunStatus } from './OutputPane'
import { shouldApplyRemote } from './shouldApplyRemote'
import { Sidebar } from './Sidebar'
import { Toolbar } from './Toolbar'

/** The file being edited. `revision` rises when the code changes from outside the editor. */
type OpenDoc =
  | { fileId: string; state: 'loaded'; code: string; revision: number }
  | { fileId: string; state: 'unavailable' | 'missing' }

const errorCode = (e: unknown) => (e as { code?: string } | null)?.code ?? ''

export function Workspace(p: { storage: Storage; onDenied(): void; onSignOut(): Promise<void> }) {
  const { storage } = p
  const onDenied = useRef(p.onDenied)
  onDenied.current = p.onDenied

  const [problem, setProblem] = useState('')
  const [nodes, setNodes] = useState<TreeNode[] | null>(null)
  const [resume, setResume] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [openFileId, setOpenFileId] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const cursors = useRef<Record<string, CursorState>>({})

  const [doc, setDocState] = useState<OpenDoc | null>(null)
  const docRef = useRef<OpenDoc | null>(null)
  const setDoc = useCallback((next: OpenDoc | null) => {
    docRef.current = next
    setDocState(next)
  }, [])

  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const [autosaver] = useState(() =>
    createAutosaver({
      save: storage.saveCode,
      onStatus: (status, error) => {
        setSaveStatus(status)
        if (error) setProblem(`Could not save your code. ${errorCode(error)}`)
      },
    }),
  )

  const openNode = nodes?.find((n) => n.id === openFileId && n.type === 'file')
  const openId = openNode?.id ?? null
  const language = openNode ? languageOf(openNode.name) : null

  /** For writes nothing waits on. They are applied on this device at once, and may fail later. */
  const write = (saved: Promise<unknown>) => {
    saved.catch((e) => setProblem(`Could not save that change. ${errorCode(e)}`))
  }

  // Folder tree
  useEffect(
    () =>
      storage.watchNodes(setNodes, (e) => {
        if (e.code === 'permission-denied') onDenied.current()
        else setProblem(`Could not load your files. ${e.code}`)
      }),
    [storage],
  )

  // Resume
  useEffect(() => {
    storage.loadWorkspace().then(
      (saved) => {
        setOpenFileId((current) => current ?? saved.openFileId)
        setExpanded((current) => new Set([...current, ...saved.expandedFolderIds]))
        cursors.current = { ...saved.cursors, ...cursors.current }
        setResume('ready')
      },
      // Without the saved state, saving would overwrite it with nothing.
      () => setResume('failed'),
    )
  }, [storage])

  const stateTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const saveState = useRef(() => {})
  saveState.current = () => {
    clearTimeout(stateTimer.current)
    stateTimer.current = undefined
    if (resume !== 'ready') return
    const state = { openFileId, expandedFolderIds: [...expanded], cursors: cursors.current }
    storage.saveWorkspace(state).catch(() => {}) // Not worth interrupting the user.
  }
  const saveStateSoon = useCallback(() => {
    clearTimeout(stateTimer.current)
    stateTimer.current = setTimeout(() => saveState.current(), 1000)
  }, [])
  useEffect(() => {
    if (resume === 'ready') saveStateSoon()
  }, [resume, openFileId, expanded, saveStateSoon])

  // Contents of the open file
  useEffect(() => {
    setDoc(null)
    if (!openId) return
    let active = true
    const stop = storage.watchContent(
      openId,
      (content) => {
        if (!active) return
        const doc = docRef.current
        if (doc?.state === 'loaded') {
          if (content.state === 'missing') setDoc({ fileId: openId, state: 'missing' })
          else if (
            content.state === 'loaded' &&
            shouldApplyRemote({
              remote: content,
              current: doc.code,
              unsaved: autosaver.hasUnsaved(openId),
            })
          )
            setDoc({ ...doc, code: content.code, revision: doc.revision + 1 })
        } else if (content.state === 'loaded') {
          const code = autosaver.unsavedCode(openId) ?? content.code
          setDoc({ fileId: openId, state: 'loaded', code, revision: 0 })
        } else setDoc({ fileId: openId, state: content.state })
      },
      (e) => active && setProblem(`Could not load this file. ${e.code}`),
    )
    return () => {
      active = false
      stop()
    }
  }, [openId, storage, autosaver, setDoc])

  // Never lose work when the page goes away
  useEffect(() => {
    const flush = () => {
      autosaver.flush()
      if (stateTimer.current) saveState.current()
    }
    const onVisibility = () => document.visibilityState === 'hidden' && flush()
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (autosaver.hasFailed()) e.preventDefault()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('beforeunload', onBeforeUnload)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('beforeunload', onBeforeUnload)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [autosaver])

  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  // Running
  const { client, frame } = useRunner()
  const [lines, setLines] = useState<OutputLine[]>([])
  const [runStatus, setRunStatus] = useState<RunStatus>('idle')
  const [outcome, setOutcome] = useState<RunOutcome | null>(null)
  const code = doc?.state === 'loaded' && doc.fileId === openId ? doc.code : null

  function runCode() {
    if (docRef.current?.state !== 'loaded' || !language) return
    client.run(language, docRef.current.code, {
      onStatus: setRunStatus,
      onOutput: (more) => setLines((old) => [...old, ...more]),
      onEnd: (result) => {
        setRunStatus('idle')
        setOutcome(result)
      },
    })
    // After run(), because that ends any earlier run and reports its outcome.
    setLines([])
    setOutcome(null)
    setRunStatus('running')
  }

  const keys = useRef({ run: runCode, save: autosaver.flush })
  keys.current = { run: runCode, save: autosaver.flush }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return
      const key = e.key.toLowerCase()
      if (key !== 's' && key !== 'enter') return
      e.preventDefault()
      e.stopPropagation()
      if (key === 's') keys.current.save()
      else keys.current.run()
    }
    // Capture, so that it comes before the editor's own shortcuts.
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [])

  function edit(code: string) {
    const doc = docRef.current
    if (doc?.state !== 'loaded' || doc.code === code) return
    setDoc({ ...doc, code })
    setSaveStatus('saving')
    autosaver.change(doc.fileId, code)
  }

  function open(id: string) {
    autosaver.flush()
    setOpenFileId(id)
  }

  function remove(ids: string[]) {
    for (const id of ids) {
      autosaver.discard(id)
      delete cursors.current[id]
    }
    if (openFileId && ids.includes(openFileId)) setOpenFileId(null)
    write(storage.remove(ids))
  }

  const [signOut, setSignOut] = useState<'no' | 'saving' | 'confirm'>('no')
  async function startSignOut() {
    setSignOut('saving')
    autosaver.flush()
    if (stateTimer.current) saveState.current()
    const saved = await Promise.race([
      storage.allSaved().then(
        () => true,
        () => false,
      ),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 3000)),
    ])
    // Edits that have not reached the server stay behind, or are lost if their save failed.
    if (saved && !autosaver.hasFailed()) void p.onSignOut()
    else setSignOut('confirm')
  }

  const clearOutput = useCallback(() => {
    setLines([])
    setOutcome(null)
  }, [])

  function body() {
    if (!nodes || resume === 'loading') return <p className="hint">Loading...</p>
    if (!openNode || !language) return <p className="hint">Choose or create a file.</p>
    if (!doc || doc.fileId !== openId) return <p className="hint">Loading...</p>
    if (doc.state !== 'loaded')
      return (
        <p className="hint">
          {doc.state === 'missing'
            ? 'This file no longer exists.'
            : 'This file is not available offline.'}
        </p>
      )
    return (
      <EditorPane
        key={`${doc.fileId}.${language}`}
        language={language}
        code={doc.code}
        revision={doc.revision}
        cursor={cursors.current[doc.fileId]}
        onChange={edit}
        onCursor={(cursor) => {
          cursors.current[doc.fileId] = cursor
          saveStateSoon()
        }}
      />
    )
  }

  return (
    <div className="workspace">
      <aside>
        <header className="brand">
          <h1>codiee</h1>
          <button
            disabled={signOut === 'saving'}
            onClick={startSignOut}
          >
            Sign out
          </button>
        </header>
        <Sidebar
          nodes={nodes ?? []}
          openFileId={openId}
          expanded={expanded}
          onToggle={(id) =>
            setExpanded((old) => {
              const next = new Set(old)
              if (!next.delete(id)) next.add(id)
              return next
            })
          }
          onOpen={open}
          onCreate={(parentId, type, name) => {
            const { id, saved } = storage.create(type, parentId, name)
            write(saved)
            if (type === 'file') open(id)
          }}
          onRename={(id, name) => write(storage.rename(id, name))}
          onMove={(id, parentId) => write(storage.move(id, parentId))}
          onDelete={remove}
        />
      </aside>
      <main>
        {problem && (
          <div className="problem" role="alert">
            {problem} <button onClick={() => setProblem('')}>Dismiss</button>
          </div>
        )}
        <Toolbar
          fileName={openNode?.name ?? ''}
          saveStatus={saveStatus}
          online={online}
          runStatus={runStatus}
          canRun={code !== null}
          onRun={runCode}
          onStop={client.stop}
        />
        <div className="editor-area">{body()}</div>
      </main>
      <OutputPane
        lines={lines}
        status={runStatus}
        outcome={outcome}
        onClear={clearOutput}
      />
      {signOut === 'confirm' && (
        <ConfirmDialog
          title="Sign out without saving?"
          message="Some changes have not been saved online. Signing out now may lose them."
          confirmLabel="Sign out anyway"
          onClose={() => setSignOut('no')}
          onConfirm={() => void p.onSignOut()}
        />
      )}
      {frame}
    </div>
  )
}
