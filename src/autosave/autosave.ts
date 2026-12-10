export type SaveStatus = 'saved' | 'saving' | 'error'

export interface Autosaver {
  change(fileId: string, code: string): void
  /** Starts all pending saves now, including retries of failed ones. */
  flush(): void
  /** Drops unsaved edits. Use before deleting a file. */
  discard(fileId: string): void
  hasUnsaved(fileId: string): boolean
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
  onStatus(status: SaveStatus): void
  delayMs?: number
}): Autosaver {
  const { save, onStatus, delayMs = 1000 } = opts
  // Each edit makes a new entry, so a save result counts only while its entry is current.
  const entries = new Map<string, Entry>()

  function settled() {
    const states = [...entries.values()].map((e) => e.state)
    if (states.includes('failed')) onStatus('error')
    else if (!states.length) onStatus('saved')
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
      () => {
        if (entries.get(fileId) !== entry) return
        entry.state = 'failed'
        settled()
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
    hasUnsaved: (fileId) => entries.has(fileId),
    unsavedCode: (fileId) => entries.get(fileId)?.code,
  }
}
