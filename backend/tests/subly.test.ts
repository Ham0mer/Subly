import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  addMonths,
  events,
  nextDue,
  local,
  monthly,
  convert,
  defaults,
  report,
  itemSchema,
  type Item,
} from '../src/domain/model.ts'
import { openStore } from '../src/database/store.ts'
import { setupAccount } from './setup.ts'
import { api } from '../src/app.ts'
import { updateServices } from '../src/config/services.ts'
import { collect, deliver } from '../src/modules/notification/reminders.ts'
import { normalize, isPublic, parseDomain, detect } from '../src/modules/asset/detect.ts'

const item: Item = {
  id: 'a',
  name: '服务 A',
  kind: 'subscription',
  category: '影音',
  logo: '',
  url: '',
  tags: '',
  amount: 20,
  currency: 'USD',
  due: '2024-01-31',
  every: 1,
  unit: 'month',
  mode: 'auto',
  status: 'active',
  trial: true,
  method: '',
  notes: '',
  host: '',
  provider: '',
  region: '',
  spec: '',
  ip: '',
  expiry: '',
  locked: false,
  offsets: null,
}
test('月末按原始日期锚定，跨年、闰日、试用与周期', () => {
  assert.deepEqual(
    events([item], [], '2024-01-01', '2024-03-31').map((e) => [e.date, e.kind]),
    [
      ['2024-01-31', 'trial'],
      ['2024-02-29', 'bill'],
      ['2024-03-31', 'bill'],
    ],
  )
  assert.equal(addMonths('2024-02-29', 12), '2025-02-28')
  assert.equal(nextDue(item, [], '2024-12-02'), '2024-12-31')
  assert.equal(nextDue({ ...item, unit: 'day', every: 7 }, [], '2024-02-01'), '2024-02-07')
  assert.equal(nextDue({ ...item, mode: 'manual' }, [], '2025-01-01'), item.due)
  assert.equal(
    events(
      [
        { ...item, status: 'paused' },
        { ...item, status: 'cancelled' },
      ],
      [],
      '2024-01-01',
      '2024-12-31',
    ).length,
    0,
  )
  assert.equal(local(new Date('2024-12-31T16:00Z'), 'Asia/Shanghai').date, '2025-01-01')
  assert.equal(itemSchema.safeParse({ ...item, due: '2024-02-31' }).success, false)
})
test('月均费用与小数换算', () => {
  assert.equal(monthly({ ...item, amount: 1200, every: 12, currency: 'CNY' }, defaults), 100)
  assert.equal(convert(1.01, 1.5), 1.52)
})
test('公开主机、注册信息与查询失败回退', async () => {
  for (const v of [
    '::1',
    '127.0.0.1',
    '10.0.0.1',
    '169.254.169.254',
    '::ffff:127.0.0.1',
    'fc00::1',
    '192.168.0.1',
    '100.64.0.1',
  ])
    assert.equal(isPublic(v), false)
  assert.equal(isPublic('8.8.8.8'), true)
  for (const v of [
    'https://example.com',
    'localhost',
    '127.1',
    'example.com:443',
    '::1',
    'foo.bar/path',
    'foo.bar?x',
  ])
    assert.throws(() => normalize(v))
  assert.equal(normalize('EXAMPLE.com.'), 'example.com')
  assert.throws(() => parseDomain({ events: [] }))
  assert.equal(
    parseDomain({
      events: [{ eventAction: 'expiration', eventDate: '2028-01-01T00:00:00Z' }],
    }).expiry?.getUTCFullYear(),
    2028,
  )
  const db = openStore(':memory:')
  db.save({ ...item, kind: 'cert', host: 'localhost', detected: '2027-01-01' })
  await detect(db, db.item('a')!)
  assert.ok(db.item('a')?.error)
  assert.equal(db.item('a')?.detected, '2027-01-01')
  db.close()
})
test('北京时间定时提醒、重复运行、停机补发与邮件失败重试', async () => {
  const db = openStore(':memory:')
  db.save(item)
  db.set('settings', JSON.stringify({ ...defaults, email: 'test@example.com' }))
  updateServices(db, { smtpHost: 'example.com', smtpFrom: 'from@example.com' })
  collect(db, new Date('2024-01-28T00:59Z'))
  assert.equal(db.notices().length, 0)
  const now = new Date('2024-01-28T01:00Z')
  collect(db, now)
  collect(db, now)
  assert.equal(db.notices().length, 1)
  await deliver(db, now, async () => {
    throw Error('mail')
  })
  assert.equal(db.notices()[0].attempts, 1)
  let sent = 0
  const mail = async () => {
    sent++
  }
  await deliver(db, now, mail)
  assert.equal(sent, 0)
  await deliver(db, new Date('2024-01-28T01:06Z'), mail)
  await deliver(db, new Date('2024-01-28T01:07Z'), mail)
  assert.equal(sent, 1)
  assert.equal(db.notices()[0].mail, 'sent')
  collect(db, new Date('2024-01-31T02:00Z'))
  assert.equal(db.notices().length, 2)
  db.close()
})
test('登录隔离、付款去重、汇率快照、编辑与删除保留历史', async () => {
  const db = openStore(':memory:')
  const password = 'a-test-password'
  const app = await api(db)
  await setupAccount(app, password)
  const call = async (
    method: 'GET' | 'PUT' | 'POST' | 'DELETE',
    url: string,
    payload?: object,
    cookie = '',
  ) => app.inject({ method, url: '/api/' + url, payload, headers: { cookie, 'x-subly': '1' } })
  assert.equal((await call('GET', 'state')).statusCode, 401)
  assert.equal((await call('POST', 'login', { password: 'wrong' })).statusCode, 400)
  const login = await call('POST', 'login', { password })
  const cookie = login.cookies[0].name + '=' + login.cookies[0].value
  const put = (key: string, body: object) => call('PUT', key, body, cookie)
  assert.equal((await put('settings', { ...defaults, rates: { CNY: 1, USD: 7.2 } })).statusCode, 200)
  const saved = (await call('POST', 'items', { ...item, mode: 'manual' }, cookie)).json()
  const data = { paid: '2024-01-31', due: item.due, amount: 21 }
  const pay = () => call('POST', 'items/' + saved.id + '/pay', data, cookie)
  const p = (await pay()).json()
  assert.equal(p.cny, 151.2)
  assert.equal((await pay()).statusCode, 400)
  assert.equal(nextDue(saved, db.payments(), '2024-01-31'), '2024-02-29')
  await put('settings', { ...defaults, rates: { CNY: 1, USD: 8 } })
  assert.equal((await put('payments/' + p.id, { ...data, amount: 10 })).json().cny, 72)
  const state = (await call('GET', 'state', undefined, cookie)).json()
  assert.deepEqual(
    report(state, '2024').map((r) => r.value),
    [160, 72],
  )
  await call('DELETE', 'items/' + saved.id, undefined, cookie)
  assert.equal(db.items().length, 0)
  assert.equal(db.payments().length, 1)
  await call('POST', 'logout', {}, cookie)
  assert.equal((await call('GET', 'export', undefined, cookie)).statusCode, 401)
  await app.close()
  db.close()
})

test('技术到期与服务商账期独立，手动锁定不改变预计扣费', () => {
  const asset: Item = {
    ...item,
    trial: false,
    kind: 'domain',
    due: '2026-12-28',
    currency: 'CNY',
    every: 12,
    amount: 73,
    expiry: '2027-01-03',
    detected: '2027-01-05',
  }
  const ledger = { items: [asset], settings: defaults, payments: [], notices: [], smtp: false }
  assert.deepEqual(
    events([asset], [], '2026-12-01', '2027-01-31').map((e) => e.date),
    ['2026-12-28', '2027-01-05'],
  )
  asset.locked = true
  assert.deepEqual(
    events([asset], [], '2026-12-01', '2027-01-31').map((e) => e.date),
    ['2026-12-28', '2027-01-03'],
  )
  assert.equal(report(ledger, '2027').length, 1)
  assert.equal(report(ledger, '2027')[0].date, '2027-12-28')
})
test('账期已变更时不重发旧邮件，按项目控制提醒', async () => {
  const db = openStore(':memory:')
  updateServices(db, { smtpHost: 'example.com', smtpFrom: 'from@example.com' })
  db.set('settings', JSON.stringify({ ...defaults, email: 'test@example.com' }))
  db.save({ ...item, offsets: [5] })
  db.save({ ...item, id: 'b', offsets: [] })
  const now = new Date('2024-01-26T01:00:00Z')
  collect(db, now)
  assert.equal(db.notices().length, 1)
  db.save({ ...item, status: 'cancelled' })
  let sent = 0
  await deliver(db, now, async () => {
    sent++
  })
  assert.equal(sent, 0)
  assert.equal(db.notices()[0].mail, 'off')
  db.close()
})
test('初次建账、密码更换、旧会话失效和导出隐私', async () => {
  const store = openStore(':memory:')
  const app = await api(store, true)
  const headers = { 'x-subly': '1', cookie: '' }
  const password = 'test-account-password'
  assert.equal(
    (await app.inject({ method: 'POST', url: '/api/login', payload: { password, setup: true } }))
      .statusCode,
    403,
  )
  const initial = await app.inject({
    method: 'POST',
    url: '/api/login',
    headers,
    payload: { password, setup: true },
  })
  headers.cookie = initial.cookies[0].name + '=' + initial.cookies[0].value
  const data = await app.inject({ method: 'GET', url: '/api/export', headers })
  assert.equal(data.statusCode, 200)
  assert.ok(!data.body.includes(store.get('hash')!))
  const changed = await app.inject({
    method: 'PUT',
    url: '/api/password',
    headers,
    payload: { current: password, password: password + '-new' },
  })
  assert.equal(changed.statusCode, 200)
  assert.equal((await app.inject({ method: 'GET', url: '/api/state', headers })).statusCode, 401)
  await app.close()
  store.close()
})
