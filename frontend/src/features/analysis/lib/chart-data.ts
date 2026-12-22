import { report, addMonths, type State } from '../../../lib/ledger/model.ts'

export function chartData(
  data: State,
  year: string,
  month: string | undefined,
  paid: boolean,
  range: number,
  locale = 'zh-CN',
) {
  const length = month ? range : 12
  const labels = Array.from({ length }, (_, k) =>
    addMonths((month || year + '-12') + '-01', k - length + 1).slice(0, 7),
  )
  const rows = Array.from(new Set(labels.map((s) => s.slice(0, 4))))
    .flatMap((y) => report(data, y))
    .filter((r) => !paid || r.paid)
  const buckets = new Map<string, number>()
  for (const r of rows)
    if (r.date.startsWith(month || year) && r.value)
      buckets.set(r.category, (buckets.get(r.category) || 0) + r.value)
  const groups = Array.from(buckets, ([name, value]) => ({ name, value })).sort(
    (a, b) => b.value - a.value,
  )
  const total = groups.reduce((v, g) => v + g.value, 0)
  const values = labels.map(
    (date) =>
      +rows
        .filter((r) => r.date.startsWith(date))
        .reduce((v, r) => v + r.value, 0)
        .toFixed(2),
  )
  const monthLabel = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  return {
    trend: labels.map((date, i) => ({
      date,
      month: monthLabel.format(new Date(date + '-01')),
      amount: values[i],
    })),
    groups,
    total,
  }
}
