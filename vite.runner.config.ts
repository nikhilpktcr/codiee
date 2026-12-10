import { defineConfig } from 'vite'

// The sandboxed iframe cannot load workers by URL, so it is built as one file with them inlined.
export default defineConfig({
  publicDir: false,
  worker: { format: 'iife' },
  build: {
    outDir: 'public',
    emptyOutDir: false,
    lib: {
      entry: 'src/runner-frame/frame.ts',
      name: 'runner',
      formats: ['iife'],
      fileName: () => 'runner.js',
    },
  },
})
