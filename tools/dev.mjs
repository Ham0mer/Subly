import { fork } from 'node:child_process'
import { resolve } from 'node:path'

// Each workspace also runs independently. Only supervise the two children we started.
const children = new Set()
let stopping = false
function stop(code) {
  if (stopping) return
  stopping = true
  process.exitCode = code
  for (const child of children) child.kill('SIGTERM')
}

function launch(file, args, cwd) {
  const child = fork(file, args, { cwd, execArgv: [] })
  children.add(child)
  child.once('error', (error) => {
    console.error(error.message)
    stop(1)
  })
  child.once('exit', (code) => {
    children.delete(child)
    stop(code ?? 1)
  })
  return child
}

process.once('SIGINT', () => stop(0))
process.once('SIGTERM', () => stop(0))
const root = resolve(import.meta.dirname, '..')
const api = launch('backend/src/index.ts', ['--dev'], root)
api.once('message', (message) => {
  if (message === 'ready' && !stopping) launch('dev.ts', [], resolve(root, 'frontend'))
})
