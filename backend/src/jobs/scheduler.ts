import cron from 'node-cron'
import type { FastifyBaseLogger } from 'fastify'
import { local } from '../domain/model.ts'
import { canDetect, detect } from '../modules/asset/detect.ts'
import { collect, deliver } from '../modules/notification/reminders.ts'
import type { Store } from '../database/store.ts'
import type { RateService } from '../modules/exchange/service.ts'
export function schedule(store: Store, fx: RateService, log: FastifyBaseLogger) {
  let active: Promise<void> | undefined
  async function run() {
    const tz = store.settings().timezone
    const today = local(new Date(), tz).date
    for (const i of store.items()) {
      if (
        i.status === 'active' &&
        canDetect(i) &&
        (!i.checked || local(new Date(i.checked), tz).date !== today)
      ) {
        await detect(store, i)
      }
    }
    collect(store, new Date())
    await deliver(store, new Date())
  }
  function tick() {
    if (!active)
      active = run()
        .catch(() => log.error({ job: 'reminders' }, '定时任务失败，将在下一分钟重试'))
        .finally(() => {
          active = undefined
        })
    return active
  }
  // Exchange-rate waits must not hold up the reminder job.
  let rates: Promise<void> | undefined
  function start() {
    rates = fx.refresh().catch(() => log.error({ job: 'rates' }, '汇率缓存更新失败'))
    return tick()
  }
  const job = cron.schedule('* * * * *', start)
  void start()
  return async () => {
    await job.stop()
    await Promise.all([active, rates])
  }
}
