// @vitest-environment jsdom
import { renderHook, cleanup } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { blank, defaults, type State } from '../../../lib/ledger/model.ts'
import { inventoryRows, useInventory } from '../hooks/useInventory'

afterEach(cleanup)

const today = '2028-02-01'
function ledger(): State {
  return {
    settings: { ...defaults, rates: { CNY: 1, USD: 7 } },
    items: [
      {
        ...blank('domain', '2028-03-31'),
        id: 'domain',
        name: '域名',
        host: 'example.org',
        amount: 12,
        currency: 'USD',
        detected: '2028-02-15',
        expiry: '2028-04-01',
      },
      {
        ...blank('subscription', '2028-01-31'),
        id: 'sub',
        name: 'Music',
        tags: 'Sound',
        notes: 'Premium',
        amount: 20,
      },
    ],
    payments: [],
    smtp: false,
    notices: [],
  }
}

test('资产按计费日与注册局到期日中较早日期排序，年费折算为人民币月均', () => {
  const rows = inventoryRows(ledger(), today, true)
  expect(rows).toHaveLength(1)
  expect(rows[0]).toMatchObject({ bill: '2028-03-31', end: '2028-02-15', date: '2028-02-15', cost: 7 })
  expect(rows[0].search).toContain('example.org')
})

test('订阅列表保留闰年月末和大小写无关的标签及备注搜索', () => {
  const rows = inventoryRows(ledger(), today, false)
  expect(rows).toHaveLength(1)
  expect(rows[0].date).toBe('2028-02-29')
  expect(rows[0].search).toContain('music sound')
  expect(rows[0].search).toContain('premium')
})

test('切换排序和组合筛选后，列表只保留匹配的项目并保持项目标识', () => {
  const data = ledger()
  data.items.push(
    {
      ...blank('subscription', '2028-04-10'),
      id: 'video',
      name: 'Video',
      amount: 12,
      currency: 'USD',
      category: '影音',
      notes: 'Premium',
    },
    {
      ...blank('subscription', '2028-03-03'),
      id: 'inactive',
      name: 'Video Archive',
      amount: 50,
      category: '影音',
      status: 'paused',
    },
  )
  const { result, rerender } = renderHook(
    (filters: string[]) =>
      useInventory(data, today, false, filters[0], filters[1], filters[2], filters[3]),
    { initialProps: ['', '', '', 'date'] },
  )
  expect(result.current.rows.map((row) => row.id)).toEqual(['sub', 'inactive', 'video'])
  rerender(['', '', '', 'cost'])
  expect(result.current.rows.map((row) => row.id)).toEqual(['video', 'sub', 'inactive'])
  rerender(['  vIDEO ', '影音', 'active', 'name'])
  expect(result.current.rows.map((row) => row.id)).toEqual(['video'])
  rerender(['unknown', '', '', 'name'])
  expect(result.current.rows).toHaveLength(0)
})
