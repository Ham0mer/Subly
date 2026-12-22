import type { Services } from '../../types.ts'
import { Problem } from '../../errors.ts'
import { rateFor, settingsSchema } from '../../domain/model.ts'

export function updateSettings({ store, fx }: Services, body: unknown) {
  const settings = settingsSchema.parse(body)
  const snapshot = fx.status()
  if (store.items().some((i) => i.amount && !rateFor(settings, i.currency, snapshot)))
    throw new Problem('请保留账本中使用的币种汇率')
  store.sqlite.transaction(() => {
    store.set('settings', JSON.stringify(settings))
    store.set('lastRun', '')
  })()
  return settings
}
