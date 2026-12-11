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
  defaults.addExtraLib(globals, 'file:///globals.d.ts')
}

monaco.editor.defineTheme('codiee', {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: 'comment', foreground: '8C94C9', fontStyle: 'italic' },
    { token: 'keyword', foreground: 'B8A4FF' },
    { token: 'string', foreground: 'FFCF70' },
    { token: 'number', foreground: 'FF9E8A' },
    { token: 'type', foreground: '7FD1FF' },
  ],
  colors: {
    'editor.background': '#252A4F',
    'editor.foreground': '#E9ECFF',
    'editorLineNumber.foreground': '#6F78B5',
    'editorLineNumber.activeForeground': '#C9D0FF',
    'editor.lineHighlightBackground': '#2E345F',
    'editor.lineHighlightBorder': '#00000000',
    'editor.selectionBackground': '#4A55A0',
    'editorCursor.foreground': '#FFC24B',
    'editorIndentGuide.background1': '#383F70',
    'editorWidget.background': '#2E345F',
    'editorOverviewRuler.border': '#00000000',
  },
})

// The editor measures letters when it opens, which may be before the font arrives.
document.fonts?.load('14px "JetBrains Mono Variable"').then(() => monaco.editor.remeasureFonts())

export { monaco }
