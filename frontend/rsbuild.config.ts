import { resolve } from 'node:path'
import { defineConfig, loadEnv } from '@rsbuild/core'
import { pluginReact } from '@rsbuild/plugin-react'
import tailwind from '@tailwindcss/postcss'
import { tanstackRouter } from '@tanstack/router-plugin/rspack'

const root = resolve(import.meta.dirname, '..')
const { rawPublicVars } = loadEnv({ cwd: root, prefixes: ['VITE_API_ORIGIN'] })
export default defineConfig(({ command }) => ({
  plugins: [pluginReact()],
  output: { cleanDistPath: command === 'build' },
  source: {
    entry: { index: './src/main.tsx' },
    define: { 'import.meta.env.VITE_API_ORIGIN': JSON.stringify(rawPublicVars.VITE_API_ORIGIN ?? '') },
  },
  html: { template: './src/index.html' },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:' + Number(process.env.PORT || 4319), changeOrigin: false },
    },
  },
  tools: {
    cssLoader: { url: { filter: (url: string) => !url.startsWith('/') } },
    postcss: { postcssOptions: { plugins: [tailwind()] } },
    rspack: {
      plugins: [
        tanstackRouter({
          target: 'react',
          autoCodeSplitting: true,
          routeFileIgnorePattern: '__tests__',
          tmpDir: './node_modules/.cache/tanstack',
        }),
      ],
    },
  },
}))
