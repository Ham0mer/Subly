import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
export default defineConfig({
  root: 'src',
  cacheDir: resolve(import.meta.dirname, '../node_modules/.vite/subly-frontend'),
  test: { setupFiles: ['./test-setup.ts'] },
})
