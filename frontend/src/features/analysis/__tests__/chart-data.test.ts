import { expect, test } from 'vitest'
import { blank, defaults, type State } from '../../../lib/ledger/model.ts'
import { chartData } from '../lib/chart-data'

function ledger(): State {
  const plan = {
    ...blank('subscription', '2027-12-31'),
    id: 'plan',
    name: '音乐',
    category: '影音',
    amount: 10,
    currency: 'USD' as const,
  }
  return {
    items: [plan],
    settings: { ...defaults, rates: { CNY: 1, USD: 7 } },
    payments: [
      {
        id: 'p',
        itemId: plan.id,
        name: plan.name,
        category: '历史分类',
        due: plan.due,
        paid: '2028-01-01',
        currency: 'USD',
        amount: 10,
        rate: 6.9,
        cny: 69,
      },
    ],
    smtp: false,
    notices: [],
  }
}

test('跨年趋势按付款日计入历史人民币金额，已付账期不重复预测', () => {
  const { trend, groups, total } = chartData(ledger(), '2028', '2028-01', false, 6)
  expect(trend).toHaveLength(6)
  expect(trend.slice(-2)).toEqual([
    { date: '2027-12', month: '12月', amount: 0 },
    { date: '2028-01', month: '1月', amount: 139 },
  ])
  expect(groups).toEqual([
    { name: '影音', value: 70 },
    { name: '历史分类', value: 69 },
  ])
  expect(total).toBe(139)
})

test('全年实付排除未付款的未来账期，并沿用支付时的分类', () => {
  const { trend, groups, total } = chartData(ledger(), '2028', undefined, true, 6)
  expect(trend).toHaveLength(12)
  expect(trend.map((point) => point.amount)).toEqual([69, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
  expect(groups).toEqual([{ name: '历史分类', value: 69 }])
  expect(total).toBe(69)
})

test('没有支出的月份保留零值趋势，不生成虚假的分类', () => {
  const { trend, groups, total } = chartData(ledger(), '2026', '2026-01', false, 12)
  expect(trend[0].date).toBe('2025-02')
  expect(trend.every((point) => point.amount === 0)).toBe(true)
  expect(groups).toEqual([])
  expect(total).toBe(0)
})
