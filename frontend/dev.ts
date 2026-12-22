import { createRsbuild, loadConfig } from '@rsbuild/core'

const { content } = await loadConfig({ command: 'dev' })
const builder = await createRsbuild({ config: content })
const { server } = await builder.startDevServer()
async function shutdown() {
  await server.close()
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
