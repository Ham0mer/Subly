import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { api } from '../src/app.ts'
import { openStore } from '../src/database/store.ts'
import { defaults, events, nextDue, type Item } from '../src/domain/model.ts'
import { setupAccount } from './setup.ts'

async function ledger(t: TestContext) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-21T16:30:00Z') })
  const db = openStore(':memory:')
  const app = await api(db)
  t.after(async () => {
    await app.close()
    db.close()
  })
  const headers = await setupAccount(app)
  const call = (method: 'POST' | 'PUT' | 'GET' | 'PATCH', path: string, payload?: object) =>
    app.inject({ method, url: '/api/' + path, headers, payload })
  return { db, call }
}

const subscription = {
  name: 'Music',
  mode: 'manual',
  amount: 30,
  start: '2026-12-13',
  backfill: true,
}

test('12 月 13 日开通的手动月付在 22 日补记一期，下次续费为 1 月 13 日', async (t) => {
  const { db, call } = await ledger(t)
  const response = await call('POST', 'items', subscription)
  assert.equal(response.statusCode, 201)
  const item = response.json<Item>()
  assert.equal(item.start, subscription.start)
  assert.equal(item.due, '2027-01-13')
  assert.equal('backfill' in item, false)
  const history = db.payments(item.id)
  assert.deepEqual(
    history.map((p) => [p.due, p.paid, p.amount, p.cny, p.backfilled]),
    [['2026-12-13', '2026-12-13', 30, 30, true]],
  )
  assert.equal(nextDue(item, history, '2027-01-15'), '2027-01-13')
  assert.deepEqual(
    events([item], history, '2026-12-22', '2027-02-28', true).map((e) => e.date),
    ['2027-01-13'],
  )
  const annual = (await call('GET', 'reports/2026')).json()
  assert.equal(annual.paid, 30)
  assert.equal(annual.expected, 30)
  assert.equal((await call('GET', 'reports/2027')).json().paid, 0)
  assert.equal((await call('PUT', 'items/' + item.id, { ...item, backfill: true })).statusCode, 200)
  assert.deepEqual(db.payments(), history)
})

test('旧订阅可补记漏掉的账期，保留原有实付、汇率和跨年统计', async (t) => {
  const { db, call } = await ledger(t)
  db.set('settings', JSON.stringify({ ...defaults, rates: { CNY: 1, USD: 7.2 } }))
  const old = (
    await call('POST', 'items', {
      name: 'Cloud',
      mode: 'manual',
      due: '2025-12-31',
      currency: 'USD',
      amount: 1.01,
      every: 3,
    })
  ).json<Item>()
  assert.equal(db.payments().length, 0)
  const path = 'items/' + old.id
  const p = (
    await call('POST', path + '/payments', {
      due: old.due,
      paid: '2025-12-30',
      amount: 2,
    })
  ).json()
  db.set('settings', JSON.stringify({ ...defaults, rates: { CNY: 1, USD: 7.5 } }))
  const updated = await call('PUT', path, { ...old, start: old.due, due: '2026-12-31', backfill: true })
  assert.equal(updated.statusCode, 200)
  assert.deepEqual(db.payment(p.id), p)
  assert.deepEqual(
    db
      .payments()
      .filter((row) => row.backfilled)
      .map((row) => [row.paid, row.cny])
      .sort(),
    [
      ['2026-03-31', 7.58],
      ['2026-06-30', 7.58],
      ['2026-09-30', 7.58],
    ],
  )
  assert.equal((await call('GET', 'reports/2025')).json().paid, 14.4)
  assert.equal((await call('GET', 'reports/2026')).json().paid, 22.74)
  assert.equal((await call('PATCH', path, { amount: 5 })).statusCode, 200)
  assert.equal(db.payments().length, 4)
})

test('关闭补记、未来开通和试用不产生付款，非法日期和开关不会部分写入', async (t) => {
  const { db, call } = await ledger(t)
  for (const options of [
    { backfill: false },
    { start: '2027-01-01' },
    { start: '', trial: true, due: '2026-12-31' },
    { start: '', unit: 'once', due: '2026-12-13' },
    { status: 'paused' },
  ]) {
    const response = await call('POST', 'items', { ...subscription, ...options })
    assert.equal(response.statusCode, 201)
  }
  assert.equal(db.payments().length, 0)
  for (const options of [{ due: '2026-12-01' }, { start: '2026-02-31' }, { backfill: 'false' }]) {
    assert.equal((await call('POST', 'items', { ...subscription, ...options })).statusCode, 400)
  }
  assert.equal(db.items().length, 5)
  assert.equal(db.payments().length, 0)
})

test('按账本时区计算自定义天数，续费当天仍待确认，不提前补记未来账期', async (t) => {
  const { db, call } = await ledger(t)
  const plan = { ...subscription, start: '2026-12-08', unit: 'day', every: 7, mode: 'auto' }
  const item = (await call('POST', 'items', plan)).json<Item>()
  assert.equal(item.due, '2026-12-22')
  assert.deepEqual(
    db
      .payments()
      .map((p) => p.due)
      .sort(),
    ['2026-12-08', '2026-12-15'],
  )
  const override = (await call('POST', 'items', { ...plan, due: '2027-01-05' })).json<Item>()
  assert.deepEqual(
    db
      .payments(override.id)
      .map((p) => p.due)
      .sort(),
    ['2026-12-08', '2026-12-15', '2026-12-22'],
  )
})

test('今天开通计首期，自动补记可更正，后续确认不会重复计费', async (t) => {
  const { db, call } = await ledger(t)
  const item = (await call('POST', 'items', { ...subscription, start: '2026-12-22' })).json<Item>()
  assert.equal(item.due, '2027-01-22')
  const first = db.payments()[0]
  assert.equal(first.due, '2026-12-22')
  const result = await call('PATCH', 'payments/' + first.id, { amount: 20, paid: '2026-12-21' })
  assert.equal(result.statusCode, 200)
  const path = 'items/' + item.id
  assert.equal((await call('PATCH', path, { backfill: true })).statusCode, 200)
  assert.equal((await call('GET', 'reports/2026')).json().paid, 20)
  assert.equal(
    (await call('POST', path + '/payments', { due: item.due, paid: '2026-12-22', amount: 30 }))
      .statusCode,
    201,
  )
  assert.equal(nextDue(item, db.payments(), '2026-12-22'), '2027-02-22')
  assert.equal((await call('GET', 'reports/2026')).json().paid, 50)
})

test('补记中途失败时同时回滚订阅和已插入的付款', async (t) => {
  const { db, call } = await ledger(t)
  db.sqlite.exec(`CREATE TRIGGER stop_second BEFORE INSERT ON payments
    WHEN (SELECT COUNT(*) FROM payments) = 1 BEGIN SELECT RAISE(ABORT, 'test'); END`)
  const result = await call('POST', 'items', { ...subscription, start: '2026-10-13' })
  assert.equal(result.statusCode, 500)
  assert.deepEqual(db.items(), [])
  assert.deepEqual(db.payments(), [])
})
