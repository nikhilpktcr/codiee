import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Sends the same headers locally as on Vercel, so the sandbox is tested as deployed. */
const vercelHeaders: Plugin = {
  name: 'vercel-headers',
  configureServer(server) {
    const { headers } = JSON.parse(readFileSync('vercel.json', 'utf8'))
    server.middlewares.use((req, res, next) => {
      const path = (req.url ?? '').split('?')[0]
      for (const rule of headers) {
        if (!new RegExp(`^${rule.source}$`).test(path)) continue
        for (const { key, value } of rule.headers) res.setHeader(key, value)
      }
      next()
    })
  },
}

export default defineConfig({
  plugins: [react(), vercelHeaders],
  // Reading a half-saved file leaves a blank page until the next save.
  server: { watch: { awaitWriteFinish: { stabilityThreshold: 150, pollInterval: 30 } } },
  test: { globals: true, environment: 'node', include: ['src/**/*.test.{ts,tsx}'] },
})
