import type { Services } from '../../types.ts'
import type { Store } from '../../database/store.ts'
import { Problem } from '../../errors.ts'
import { randomUUID } from 'node:crypto'
import {
  itemSchema,
  rateFor,
  backfillPlan,
  local,
  blank,
  renewalFromStart,
  type Item,
} from '../../domain/model.ts'
import { detect, normalize } from '../asset/detect.ts'
import { makePayment } from '../payment/factory.ts'
import { partialItem, itemFilters } from './schema.ts'

export function getItem(store: Store, id: string) {
  const item = store.item(id)
  if (!item) throw new Problem('项目已不存在', 404)
  return item
}

export function subscriptionService({ store, fx }: Services) {
  async function save(body: unknown, previous?: Item, backfill = false) {
    const input = itemSchema.parse(body)
    if (input.host && ['domain', 'cert'].includes(input.kind)) {
      try {
        input.host = normalize(input.host)
      } catch {
        throw new Problem('请填写有效的完整域名，不含协议和端口')
      }
    } else input.host = ''
    if (!input.expiry) input.locked = false
    if (input.kind === 'subscription') input.expiry = ''
    if (input.mode === 'none') {
      input.due = ''
      input.amount = 0
      input.trial = false
    }
    const settings = store.settings()
    const rate = rateFor(settings, input.currency, fx.status())
    if (input.amount && !rate) throw new Problem('请先在系统设置中填写 ' + input.currency + ' 汇率')
    const base = previous && previous.host === input.host && previous.kind === input.kind ? previous : {}
    const item: Item = { ...base, ...input, id: previous?.id || randomUUID() }
    if (!input.start) delete item.start
    if (input.kind === 'domain' && previous?.provider !== input.provider) {
      delete item.domainQuote
      delete item.quoteError
    }
    store.sqlite.transaction(() => {
      store.save(item)
      if (backfill && rate) {
        const today = local(new Date(), settings.timezone).date
        const plan = backfillPlan(item, today, store.payments(item.id))
        for (const date of plan?.dates() ?? []) {
          const payment = makePayment(
            item,
            date,
            date,
            item.amount,
            rate,
            !settings.rates[item.currency],
          )
          store.pay({ ...payment, backfilled: true })
        }
      }
      store.set('lastRun', '')
    })()
    if (item.kind === 'domain' && item.host) {
      await detect(store, item)
      store.set('lastRun', '')
      return getItem(store, item.id)
    }
    return item
  }

  function list(query: unknown) {
    const { kind, status } = itemFilters.parse(query)
    return store
      .items()
      .filter((item) => (!kind || item.kind === kind) && (!status || item.status === status))
  }
  async function create(data: unknown) {
    const { backfill, ...body } = partialItem.parse(data)
    const input = { ...blank(body.kind || 'subscription', ''), ...body }
    if (input.start && body.due === undefined)
      input.due = renewalFromStart(input, local(new Date(), store.settings().timezone).date)

    return save(input, undefined, backfill)
  }
  function patch(id: string, data: unknown) {
    const item = getItem(store, id)
    const { backfill, ...patch } = partialItem.strict().parse(data)
    return save({ ...item, ...patch }, item, backfill)
  }
  function replace(id: string, data: unknown) {
    const item = getItem(store, id)
    const { backfill, ...input } = partialItem.parse(data)
    return save(input, item, backfill)
  }
  function remove(id: string) {
    store.remove(getItem(store, id).id)
    return { ok: true }
  }
  return { list, create, patch, replace, remove }
}
