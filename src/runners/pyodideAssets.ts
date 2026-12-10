const BASE = '/pyodide/0.27.7/'
const FILES = [
  'pyodide.js',
  'pyodide.asm.js',
  'pyodide.asm.wasm',
  'python_stdlib.zip',
  'pyodide-lock.json',
]

/** Downloads Python here, where the browser can cache it, because the sandbox cannot. */
export async function loadPyodideAssets(): Promise<Record<string, ArrayBuffer>> {
  const entries = await Promise.all(
    FILES.map(async (name) => {
      const response = await fetch(BASE + name)
      if (!response.ok) throw new Error(`${name}: ${response.status}`)
      return [name, await response.arrayBuffer()] as const
    }),
  )
  return Object.fromEntries(entries)
}
