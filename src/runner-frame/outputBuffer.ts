import type { OutputLine } from '../runners/protocol'

const MAX_LINES = 5000
const MAX_CHARS = 1_000_000
const INTERVAL_MS = 50
// Sent at once, so they are not lost if the code then loops forever without printing.
const IMMEDIATE_LINES = 200

/** Groups output into batches and caps it, so a printing loop cannot freeze the app. */
export function createOutputBuffer(
  emit: (lines: OutputLine[]) => void,
  now: () => number = () => performance.now(),
) {
  let pending: OutputLine[] = []
  let count = 0
  let chars = 0
  let full = false
  let lastEmit = now()
  let timer: ReturnType<typeof setTimeout> | undefined

  function flush() {
    clearTimeout(timer)
    timer = undefined
    lastEmit = now()
    if (!pending.length) return
    const lines = pending
    pending = []
    emit(lines)
  }

  function push(line: OutputLine) {
    if (full) return
    for (const text of line.text.split('\n', MAX_LINES + 2)) {
      chars += text.length
      if (++count > MAX_LINES || chars > MAX_CHARS) {
        const limit = count > MAX_LINES ? '5,000 lines' : '1 million characters'
        pending.push({ stream: 'stderr', text: `Output limit reached (${limit}).` })
        full = true
        break
      }
      pending.push({ stream: line.stream, text })
    }
    // A busy loop never lets a timer fire, so emit from here once enough time has passed.
    if (count <= IMMEDIATE_LINES || full || now() - lastEmit >= INTERVAL_MS) flush()
    else timer ??= setTimeout(flush, INTERVAL_MS)
  }

  return { push, flush }
}
