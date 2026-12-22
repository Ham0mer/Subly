import type { Services } from '../../types.ts'
import { Problem } from '../../errors.ts'
import { getItem } from '../subscription/service.ts'
import { validAmount, events, rateFor, local, convert } from '../../domain/model.ts'
import { paymentSchema, correction } from './schema.ts'
import { makePayment } from './factory.ts'

export function paymentService({ store, fx }: Services) {
  function record(id: string, body: unknown, legacy = false) {
    const item = getItem(store, id)
    const input = paymentSchema.parse(body)
    if (!validAmount(input.amount, item.currency)) throw new Problem('请检查原币金额的小数位数')
    const settings = store.settings()
    const today = local(new Date(), settings.timezone).date
    const rate = rateFor(settings, item.currency, fx.status())
    if (!rate) throw new Problem('请先设置汇率')
    if (input.paid > today) throw new Problem('付款日期不能晚于今天')
    const payments = store.payments(item.id)
    if (!legacy && payments.some((p) => p.due === input.due)) throw new Problem('本期已记录付款', 409)
    if (
      item.status !== 'active' ||
      !events([item], payments, input.due, input.due).some((e) => e.kind !== 'expiry')
    )
      throw new Problem('该期已记录或不在续费计划内')
    const payment = makePayment(
      item,
      input.due,
      input.paid,
      input.amount,
      rate,
      !settings.rates[item.currency],
    )
    store.sqlite.transaction(() => {
      store.pay(payment)
      if (item.trial && input.due === item.due) store.save({ ...item, trial: false })
    })()
    return payment
  }
  function paymentById(id: string) {
    const payment = store.payment(id)
    if (!payment) throw new Problem('付款记录不存在', 404)
    return payment
  }

  function remove(id: string) {
    const payment = paymentById(id)
    store.sqlite.transaction(() => {
      store.removePayment(payment.id)
      store.set('lastRun', '')
    })()
  }
  function correct(id: string, body: unknown, partial = false) {
    const old = paymentById(id)
    const { amount, paid } = partial
      ? { ...old, ...correction.partial().strict().parse(body) }
      : correction.parse(body)
    if (!validAmount(amount, old.currency)) throw new Problem('请检查原币金额的小数位数')
    if (paid > local(new Date(), store.settings().timezone).date)
      throw new Problem('付款日期不能晚于今天')
    const payment = { ...old, amount, paid, cny: convert(amount, old.rate) }
    store.pay(payment)
    return payment
  }

  return { record, paymentById, correct, remove }
}
