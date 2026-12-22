import { resolve } from 'node:path'
import fastifyStatic from '@fastify/static'
import { api } from './app.ts'
import { openStore } from './database/store.ts'
import { schedule } from './jobs/scheduler.ts'
import { rateService } from './modules/exchange/service.ts'

process.umask(0o077)
const dev = process.argv.includes('--dev')
const store = openStore()
const fx = rateService(store)
const app = await api(store, dev, fx)
const port = Number(process.env.PORT || 4319)
const host = '127.0.0.1'
if (!dev && process.env.API_ONLY !== 'true')
  await app.register(fastifyStatic, { root: resolve('frontend/dist') })
await app.listen({ host, port }).catch(async (error: NodeJS.ErrnoException) => {
  await app.close()
  store.close()
  if (error.code === 'EADDRINUSE') {
    app.log.error({ port }, '端口正在使用。请检查已有服务，避免对同一账本启动多个实例。')
    process.exit(1)
  }
  throw error
})
const stop = schedule(store, fx, app.log)
process.send?.('ready')
async function shutdown() {
  await app.close()
  await stop()
  store.close()
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
