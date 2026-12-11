import { useEffect, useRef } from 'react'
import type { CursorState, Language } from '../types'
import { monaco } from './monacoSetup'

const MONACO_LANGUAGE: Record<Language, string> = {
  js: 'javascript',
  ts: 'typescript',
  py: 'python',
}

/** Something to do in the editor, from a button outside it. */
export type EditorCommand =
  | { kind: 'line'; line: number }
  | { kind: 'insert'; text: string }
  | { kind: 'indent' }
  | { kind: 'undo' }

/**
 * Give this a new `key` for each file. After mounting, `code` is used only when `revision`
 * changes, so a late render cannot undo typing.
 */
export default function EditorPane(p: {
  language: Language
  code: string
  revision: number
  cursor: CursorState | undefined
  /** Each new object is carried out once. */
  command: EditorCommand | null
  onChange(code: string): void
  onCursor(cursor: CursorState): void
}) {
  const container = useRef<HTMLDivElement>(null)
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor>(null)
  const props = useRef(p)
  props.current = p

  useEffect(() => {
    const { language, code, cursor } = props.current
    // The extension in the URI tells the type checker whether this is JS or TS.
    const uri = monaco.Uri.parse(`file:///${crypto.randomUUID()}.${language}`)
    const model = monaco.editor.createModel(code, MONACO_LANGUAGE[language], uri)
    const editor = monaco.editor.create(container.current!, {
      model,
      theme: 'codiee',
      fontFamily: '"JetBrains Mono Variable", Consolas, monospace',
      padding: { top: 14, bottom: 14 },
      overviewRulerBorder: false,
      automaticLayout: true,
      fontSize: 14,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      tabSize: language === 'py' ? 4 : 2,
      detectIndentation: false,
      ariaLabel: 'Code',
      // Practice, as on a whiteboard: never offer code. See also monacoSetup.
      quickSuggestions: false,
      suggestOnTriggerCharacters: false,
      wordBasedSuggestions: 'off',
      snippetSuggestions: 'none',
      parameterHints: { enabled: false },
      hover: { enabled: 'off' },
    })
    editorRef.current = editor
    if (cursor) {
      editor.setPosition({ lineNumber: cursor.line, column: cursor.column })
      editor.setScrollTop(cursor.scrollTop)
    }
    editor.focus()

    const reportCursor = () => {
      const at = editor.getPosition()
      if (!at) return
      props.current.onCursor({
        line: at.lineNumber,
        column: at.column,
        scrollTop: editor.getScrollTop(),
      })
    }
    editor.onDidChangeModelContent(() => props.current.onChange(model.getValue()))
    editor.onDidChangeCursorPosition(reportCursor)
    editor.onDidScrollChange(reportCursor)

    // Clicking a button or empty space takes focus from the editor. These shortcuts still mean the code.
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      const focused = document.activeElement
      const inEditor = container.current!.contains(focused)
      const elsewhere = !focused || focused === document.body || focused instanceof HTMLButtonElement
      if (!inEditor && !elsewhere) return

      if (e.key === '/') {
        e.preventDefault()
        e.stopPropagation()
        editor.focus()
        editor.trigger('keyboard', 'editor.action.commentLine', null)
      } else if (e.key.toLowerCase() === 'a' && !e.shiftKey && !inEditor) {
        e.preventDefault()
        editor.focus()
        editor.setSelection(model.getFullModelRange())
      }
    }
    window.addEventListener('keydown', onKey, true)

    return () => {
      window.removeEventListener('keydown', onKey, true)
      editorRef.current = null
      editor.dispose()
      model.dispose()
    }
  }, [])

  useEffect(() => {
    const editor = editorRef.current
    const model = editor?.getModel()
    const { code } = props.current
    if (!editor || !model || model.getValue() === code) return
    const view = editor.saveViewState()
    model.setValue(code)
    editor.restoreViewState(view)
  }, [p.revision])

  // Starts as the current request, so that opening another file does not repeat it.
  const handled = useRef(p.command)
  useEffect(() => {
    const editor = editorRef.current
    const { command } = p
    if (!editor || !command || handled.current === command) return
    handled.current = command
    editor.focus()
    switch (command.kind) {
      case 'line':
        editor.setPosition({ lineNumber: command.line, column: 1 })
        editor.revealLineInCenterIfOutsideViewport(command.line)
        break
      case 'insert':
        editor.trigger('keyboard', 'type', { text: command.text })
        break
      case 'indent':
        editor.trigger('button', 'tab', null)
        break
      case 'undo':
        editor.trigger('button', 'undo', null)
    }
  }, [p.command])

  return <div className="editor" ref={container} />
}
