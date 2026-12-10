export type SaveStatus = 'saved' | 'saving' | 'error'

export interface Autosaver {
  change(fileId: string, code: string): void
  /** Starts all pending saves now, including retries of failed ones. */
  flush(): void
  /** Drops unsaved edits. Use before deleting a file. */
  discard(fileId: string): void
  hasUnsaved(fileId: string): boolean
  /** Whether any file's latest save failed, so its code exists only here. */
  hasFailed(): boolean
  /** The latest code not yet known to be saved. */
  unsavedCode(fileId: string): string | undefined
}

interface Entry {
  code: string
  state: 'pending' | 'saving' | 'failed'
  timer?: ReturnType<typeof setTimeout>
}

export function createAutosaver(opts: {
  save(fileId: string, code: string): Promise<void>
  onStatus(status: SaveStatus, error?: unknown): void
  delayMs?: number
}): Autosaver {
  const { save, onStatus, delayMs = 1000 } = opts
  // Each edit makes a new entry, so a save result counts only while its entry is current.
  const entries = new Map<string, Entry>()

  const hasFailed = () => [...entries.values()].some((e) => e.state === 'failed')

  function settled(error?: unknown) {
    if (hasFailed()) onStatus('error', error)
    else if (!entries.size) onStatus('saved')
  }

  // Never waits for an earlier save: Firestore writes do not resolve while offline.
  function start(fileId: string, entry: Entry) {
    clearTimeout(entry.timer)
    entry.state = 'saving'
    onStatus('saving')
    save(fileId, entry.code).then(
      () => {
        if (entries.get(fileId) !== entry) return
        entries.delete(fileId)
        settled()
      },
      (error) => {
        if (entries.get(fileId) !== entry) return
        entry.state = 'failed'
        settled(error)
      },
    )
  }

  return {
    change(fileId, code) {
      clearTimeout(entries.get(fileId)?.timer)
      const entry: Entry = { code, state: 'pending' }
      entry.timer = setTimeout(() => start(fileId, entry), delayMs)
      entries.set(fileId, entry)
    },
    flush() {
      for (const [id, entry] of entries) if (entry.state !== 'saving') start(id, entry)
    },
    discard(fileId) {
      const entry = entries.get(fileId)
      if (!entry) return
      clearTimeout(entry.timer)
      entries.delete(fileId)
      settled()
    },
    hasFailed,
    hasUnsaved: (fileId) => entries.has(fileId),
    unsavedCode: (fileId) => entries.get(fileId)?.code,
  }
}
