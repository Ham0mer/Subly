import { test } from 'node:test'
import assert from 'node:assert/strict'
import { api } from '../../backend/src/app.ts'
import { openStore } from '../../backend/src/database/store.ts'
import { setupAccount } from '../../backend/tests/setup.ts'
import * as server from '../../backend/src/domain/model.ts'
import {
  blank,
  convert,
  events,
  itemSchema,
  local,
  nextDue,
  pastPeriodCount,
  renewalFromStart,
  report,
  type Input,
  type Item,
  type Payment,
  type State,
} from '../../frontend/src/lib/ledger/model.ts'

function payment(item: Item): Payment {
  return {
    id: 'paid-' + item.id,
    itemId: item.id,
    name: item.name,
    category: item.category,
    due: item.due,
    paid: item.due,
    currency: item.currency,
    amount: item.amount,
    rate: 1,
    cny: item.amount,
  }
}

for (const [side, ledger] of [
  ['浏览器', { nextDue, events }],
  ['服务端', server],
] as const) {
  test(side + '只跳过同一项目的已付账期，保留逾期的手动、一次性和试用项目', () => {
    const base = blank('subscription', '2028-01-31')
    const manual: Item = { ...base, id: 'a', name: 'A', mode: 'manual' }
    const trial: Item = { ...manual, id: 'b', name: 'B', trial: true }
    const once: Item = { ...base, id: 'c', name: 'C', unit: 'once' }
    const auto: Item = { ...base, id: 'd', name: 'D' }
    const history = [payment(manual)]
    const today = '2028-03-01'
    const items = [auto, once, manual, trial]
    assert.deepEqual(
      items.map((item) => ledger.nextDue(item, history, today)),
      ['2028-03-31', '2028-01-31', '2028-02-29', '2028-01-31'],
    )
    const list = (overdue: boolean) =>
      ledger
        .events(items, history, today, '2028-03-31', overdue)
        .map(({ item, date, kind }) => [item.id, date, kind])
    assert.deepEqual(list(false), [['d', '2028-03-31', 'bill']])
    assert.deepEqual(list(true), [
      ['b', '2028-01-31', 'trial'],
      ['c', '2028-01-31', 'bill'],
      ['a', '2028-02-29', 'bill'],
      ['d', '2028-03-31', 'bill'],
    ])
    assert.equal(ledger.nextDue(once, [payment(once)], today), '')
  })

  test(side + '已付到日期上限时不再生成无法录入的下次续费日', () => {
    const item = { ...blank('subscription', '9999-12-31'), id: 'last', every: 365 }
    const history = [payment(item)]
    assert.equal(ledger.nextDue(item, [], item.due), item.due)
    assert.equal(ledger.nextDue({ ...item, mode: 'manual' }, history, item.due), '')
    assert.equal(ledger.nextDue(item, history, item.due), '')
    assert.deepEqual(ledger.events([item], history, item.due, item.due), [])
  })
}

test('浏览器预览与真实 API 的续费日期、已付账期、日历和报表一致', async (t) => {
  const now = new Date('2026-12-21T16:30Z')
  t.mock.timers.enable({ apis: ['Date'], now: now.getTime() })
  const db = openStore(':memory:')
  const app = await api(db)
  t.after(async () => {
    await app.close()
    db.close()
  })
  const headers = await setupAccount(app)
  const get = async (url: string) => {
    const response = await app.inject({ url: '/api/' + url, headers })
    assert.equal(response.statusCode, 200)
    return response.json()
  }
  const settings = ((await get('state')) as State).settings
  const today = local(now, settings.timezone).date
  assert.equal(today, '2026-12-22')
  const rate = 7.5
  assert.equal(
    (await app.inject({ method: 'PUT', url: '/api/rates', headers, payload: { currency: 'USD', rate } }))
      .statusCode,
    200,
  )
  for (const [start, unit, every, mode] of [
    ['2026-12-13', 'month', 1, 'manual'],
    ['2024-02-29', 'month', 12, 'auto'],
    ['2026-01-31', 'month', 3, 'manual'],
    ['2026-12-01', 'day', 7, 'auto'],
    ['2026-12-22', 'day', 1, 'manual'],
    ['2027-01-02', 'month', 1, 'auto'],
  ] as const) {
    const form: Input = {
      ...blank('subscription', today),
      name: start,
      start,
      mode,
      every,
      unit,
      currency: 'USD' as const,
      amount: 1.01,
    }
    const due = renewalFromStart(form, today)
    const preview = itemSchema.parse({ ...form, due })
    const response = await app.inject({
      method: 'POST',
      url: '/api/items',
      headers,
      payload: { ...form, due: undefined, backfill: true },
    })
    assert.equal(response.statusCode, 201)
    const saved = response.json<Item>()
    assert.equal(saved.due, due)
    const history = await get('items/' + saved.id + '/payments')
    assert.equal(history.length, pastPeriodCount(preview, today, []))
    assert.equal(pastPeriodCount(preview, today, history), 0)
    assert.equal(nextDue(saved, history, today), due)
    for (const row of history) assert.equal(row.cny, convert(form.amount, rate))
  }
  const ledger: State = await get('state')
  assert.deepEqual((await get('reports/2026')).rows, report(ledger, '2026'))
  assert.deepEqual(
    await get('events?start=2026-12-22&end=2027-02-28'),
    events(ledger.items, ledger.payments, today, '2027-02-28'),
  )
})
