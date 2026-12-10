// Serves Python from this site instead of a CDN. The version is in the path so it can be cached forever.
import { cpSync, mkdirSync, readFileSync } from 'node:fs'

const { version } = JSON.parse(readFileSync('node_modules/pyodide/package.json', 'utf8'))
const target = `public/pyodide/${version}`
mkdirSync(target, { recursive: true })
for (const file of ['pyodide.js', 'pyodide.asm.js', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'])
  cpSync(`node_modules/pyodide/${file}`, `${target}/${file}`)
