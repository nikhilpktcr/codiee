import * as monaco from 'monaco-editor'
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker'
import TsWorker from 'monaco-editor/language/typescript/ts.worker.js?worker'

self.MonacoEnvironment = {
  getWorker: (_id, label) =>
    label === 'typescript' || label === 'javascript' ? new TsWorker() : new EditorWorker(),
}

// Code runs without a page, so leave out browser globals. They would also clash with
// common names such as `name`. Every file is treated as a module (moduleDetection: force).
const globals = `
interface Console {
  log(...args: any[]): void; info(...args: any[]): void; debug(...args: any[]): void;
  warn(...args: any[]): void; error(...args: any[]): void; table(...args: any[]): void;
  dir(...args: any[]): void;
}
declare var console: Console;
declare function setTimeout(fn: (...args: any[]) => void, ms?: number, ...args: any[]): number;
declare function clearTimeout(id?: number): void;
declare function setInterval(fn: (...args: any[]) => void, ms?: number, ...args: any[]): number;
declare function clearInterval(id?: number): void;
declare function queueMicrotask(fn: () => void): void;
declare function structuredClone<T>(value: T): T;
declare var performance: { now(): number };
`
const { typescriptDefaults, javascriptDefaults } = monaco.typescript
for (const defaults of [typescriptDefaults, javascriptDefaults]) {
  defaults.setCompilerOptions({
    target: 99, // ESNext
    module: 99, // ESNext
    moduleDetection: 3, // Force
    lib: ['esnext'],
    allowJs: true,
    allowNonTsExtensions: true,
    strict: true,
  })
  // Only error underlines. Code is never suggested, not even on Ctrl+Space.
  defaults.setModeConfiguration({ diagnostics: true })
  defaults.addExtraLib(globals, 'file:///globals.d.ts')
}

// The editor loads these late, and until then Ctrl+/ does nothing.
for (const [language, lineComment] of [
  ['javascript', '//'],
  ['typescript', '//'],
  ['python', '#'],
])
  monaco.languages.setLanguageConfiguration(language, { comments: { lineComment } })

monaco.editor.defineTheme('codiee', {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: 'comment', foreground: '9A8B7D', fontStyle: 'italic' },
    { token: 'keyword', foreground: 'FF9A3D' },
    { token: 'string', foreground: 'FFD9A8' },
    { token: 'number', foreground: 'FF7F5C' },
    { token: 'type', foreground: 'FFB866' },
  ],
  colors: {
    'editor.background': '#0E0D0C',
    'editor.foreground': '#FBF3EA',
    'editorLineNumber.foreground': '#7D6E61',
    'editorLineNumber.activeForeground': '#FF9A3D',
    'editor.lineHighlightBackground': '#1B1918',
    'editor.lineHighlightBorder': '#00000000',
    'editor.selectionBackground': '#6B3A0E',
    'editorCursor.foreground': '#FF8C24',
    'editorIndentGuide.background1': '#3A3029',
    'editorWidget.background': '#1B1918',
    'editorBracketHighlight.foreground1': '#FF9A3D',
    'editorBracketHighlight.foreground2': '#FFD9A8',
    'editorBracketHighlight.foreground3': '#D9A06B',
    'editorOverviewRuler.border': '#00000000',
  },
})

// The editor measures letters when it opens, which may be before the font arrives.
document.fonts?.load('14px "JetBrains Mono Variable"').then(() => monaco.editor.remeasureFonts())

export { monaco }
