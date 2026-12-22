import type { Services } from '../../types.ts'
import { Problem } from '../../errors.ts'
import { events, days, report, type State } from '../../domain/model.ts'
import { smtpReady } from '../notification/reminders.ts'
import { eventRange, reportYear } from './schema.ts'

export function statisticsService({ store, fx }: Services) {
  const state = (): State => ({
    items: store.items(),
    payments: store.payments(),
    notices: store.notices(),
    settings: store.settings(),
    smtp: smtpReady(store),
    fx: fx.status(),
  })

  function calendar(query: unknown) {
    const { start, end } = eventRange.parse(query)
    if (end < start || days(end, start) > 365) throw new Problem('日期区间应为 1 至 366 天')
    return events(store.items(), store.payments(), start, end)
  }
  function annual(params: unknown) {
    const { year } = reportYear.parse(params)
    const rows = report(state(), year)
    const total = (paidOnly: boolean) =>
      rows.reduce(
        (amount, row) => (paidOnly && !row.paid ? amount : amount + Math.round(row.value * 100)),
        0,
      ) / 100
    return { year, currency: 'CNY', expected: total(false), paid: total(true), rows }
  }
  return { state, calendar, annual }
}
