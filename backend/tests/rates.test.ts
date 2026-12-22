import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { openStore } from '../src/database/store.ts'
import { api } from '../src/app.ts'
import { rateService } from '../src/modules/exchange/service.ts'
import { convert, defaults, monthly, rateFor, report, type State } from '../src/domain/model.ts'

import { updateServices } from '../src/config/services.ts'
const key = randomUUID()
function configuredStore() {
  const store = openStore(':memory:')
  updateServices(store, { exchangeKey: key })
  return store
}

// Fixture quotes are units of each foreign currency per CNY.
const data = {
  base: 'CNY',
  rates: { USD: 0.125, EUR: 0.1, GBP: 0.08, CAD: 0.2, AUD: 0.25, JPY: 20, TRY: 5 },
  data_updated_at: '2026-01-01T00:00:00Z',
  delayed_minutes: 15,
}

test('CNY 直接换算七种外币，合并并发刷新，缓存和手动设置相互独立', async (t) => {
  const db = configuredStore()
  t.after(() => db.close())
  let calls = 0
  const request: typeof fetch = async (url, options) => {
    calls++
    assert.equal(url, 'https://api.exchangerate.dev/v1/latest/CNY?symbols=USD,EUR,GBP,CAD,AUD,JPY,TRY')
    assert.equal(options?.method, 'GET')
    assert.ok(new Headers(options?.headers).get('authorization') === 'Bearer ' + key)
    return Response.json(data)
  }
  let now = Date.parse('2026-01-01T16:00:00Z')
  const clock = () => now
  const fx = rateService(db, request, clock)
  await Promise.all([fx.refresh(), fx.refresh(true)])
  await rateService(db, request, clock).refresh()
  assert.equal(calls, 1)
  const snapshot = fx.status()
  assert.equal(snapshot.delayedMinutes, 15)
  assert.deepEqual(snapshot.rates, { USD: 8, EUR: 10, GBP: 12.5, CAD: 5, AUD: 4, JPY: 0.05, TRY: 0.2 })
  assert.equal(convert(100, rateFor(defaults, 'JPY', snapshot)!), 5)
  assert.equal(rateFor(defaults, 'CNY', snapshot), 1)
  assert.equal(rateFor({ ...defaults, rates: { CNY: 1, USD: 7.2 } }, 'USD', snapshot), 7.2)
  assert.deepEqual(db.settings(), defaults)
  assert.ok(!db.get('exchange')!.includes(key))
  now += 15 * 60_000
  await fx.refresh()
  assert.equal(calls, 1)
  now = Date.parse('2026-01-02T16:00:00Z')
  await fx.refresh()
  assert.equal(calls, 2)
})

test('仅在账本时区零点自动同步，跨年、手动更新和重启均不改变排期', async (t) => {
  const db = configuredStore()
  t.after(() => db.close())
  let now = Date.parse('2026-12-31T15:59:00Z')
  let calls = 0
  const service = () =>
    rateService(
      db,
      async () => {
        calls++
        return Response.json(data)
      },
      () => now,
    )
  const fx = service()
  await fx.refresh()
  assert.equal(calls, 0)
  await fx.refresh(true)
  assert.equal(calls, 1)
  now += 60_000
  await fx.refresh()
  assert.equal(calls, 2)
  now += 20_000
  await service().refresh()
  assert.equal(calls, 2)
  now = Date.parse('2027-01-02T03:00:00Z')
  await service().refresh()
  assert.equal(calls, 2)
  db.set('settings', JSON.stringify({ ...defaults, timezone: 'America/Los_Angeles' }))
  now = Date.parse('2027-01-02T07:59:00Z')
  await fx.refresh()
  assert.equal(calls, 2)
  now += 60_000
  await fx.refresh()
  assert.equal(calls, 3)
})

test('零点查询失败后当天不会再次自动请求，手动仍可刷新', async (t) => {
  const db = configuredStore()
  t.after(() => db.close())
  let calls = 0
  const fx = rateService(
    db,
    async () => {
      calls++
      return calls === 1 ? new Response(null, { status: 503 }) : Response.json(data)
    },
    () => Date.parse('2026-01-01T16:00:00Z'),
  )
  await fx.refresh()
  assert.ok(fx.status().error)
  await fx.refresh()
  assert.equal(calls, 1)
  await fx.refresh(true)
  assert.equal(calls, 2)
  assert.equal(fx.status().rates.USD, 8)
})

test('401 停止自动和手动重试，过长的限流等待跨刷新生效，异常数据保留原值', async (t) => {
  const db = configuredStore()
  t.after(() => db.close())
  await rateService(db, async () => Response.json(data)).refresh(true)
  for (const response of [
    Response.json({ ...data, base: 'USD' }),
    Response.json({ ...data, rates: { ...data.rates, JPY: 0 } }),
    Response.json({ ...data, rates: { USD: 3 } }),
    Response.json({ ...data, stale: { GBP: true } }),
    new Response(null, { status: 401 }),
    new Response(null, { status: 429, headers: { 'Retry-After': '301' } }),
  ]) {
    if (response.status === 429) updateServices(db, { exchangeKey: randomUUID() })
    let calls = 0
    const fx = rateService(db, async () => {
      calls++
      return response
    })
    await fx.refresh(true)
    assert.ok(fx.status().error)
    assert.equal(fx.status().rates.USD, 8)
    if (response.status === 401 || response.status === 429) {
      await fx.refresh(true)
      assert.equal(calls, 1)
      assert.match(fx.status().error!, response.status === 401 ? /缺失或无效/ : /301 秒/)
    }
  }
})

test('自动汇率用于新增、付款及预计支出，更新后不重算历史，导出不含密钥', async (t) => {
  const db = configuredStore()
  let usd = 0.125
  let calls = 0
  const fx = rateService(db, async () => {
    calls++
    return Response.json({ ...data, rates: { ...data.rates, USD: usd } })
  })
  const app = await api(db, false, fx)
  t.after(async () => {
    await app.close()
    db.close()
  })
  const session = await app.inject({
    method: 'POST',
    url: '/api/login',
    headers: { 'x-subly': '1' },
    payload: { password: 'test-credential', setup: true },
  })
  const cookie = session.cookies[0].name + '=' + session.cookies[0].value
  const post = (path: string, payload?: object) =>
    app.inject({ url: '/api/' + path, method: 'POST', headers: { cookie, 'x-subly': '1' }, payload })
  assert.equal(
    (await app.inject({ url: '/api/rates/refresh', method: 'POST', headers: { 'x-subly': '1' } }))
      .statusCode,
    401,
  )
  assert.equal(calls, 0)
  assert.equal((await post('rates/refresh')).json().rates.USD, 8)
  const item = (
    await post('items', {
      name: 'Test',
      currency: 'USD',
      amount: 20,
      due: '2024-01-01',
      mode: 'manual',
      kind: 'subscription',
      unit: 'month',
      every: 1,
      status: 'active',
      trial: false,
      category: '软件',
      logo: '',
      url: '',
      tags: '',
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
    })
  ).json()
  assert.equal(
    (await post('items/' + item.id + '/pay', { amount: 20, due: item.due, paid: item.due })).json().cny,
    160,
  )
  usd = 0.2
  await post('rates/refresh')
  const exported = await app.inject({ url: '/api/export', headers: { cookie } })
  assert.ok(!exported.body.includes(key))
  const state = exported.json<State>()
  assert.equal(monthly(item, state.settings, state.fx), 100)
  assert.deepEqual(
    report(state, '2024').map((r) => r.value),
    [100, 160],
  )
  assert.equal(state.payments[0].rate, 8)
  updateServices(db, { exchangeKey: null })
  assert.equal((await post('rates/refresh')).statusCode, 400)
  assert.equal(calls, 2)
  assert.equal(fx.status().rates.USD, 5)
})

test('401 停用状态跨重启保留，只有更换汇率密钥才恢复，移除后不再使用旧密钥重试', async (t) => {
  const db = configuredStore()
  t.after(() => db.close())
  const replacement = randomUUID()
  let calls = 0
  const request: typeof fetch = async (_, options) => {
    calls++
    if (calls === 1) return new Response(null, { status: 401 })
    assert.ok(new Headers(options?.headers).get('authorization') === 'Bearer ' + replacement)
    return Response.json(data)
  }
  await rateService(db, request).refresh(true)
  const fx = rateService(db, request)
  assert.equal(fx.status().invalidKey, true)
  updateServices(db, { exchangeKey: key, readKey: randomUUID() })
  await fx.refresh(true)
  assert.equal(calls, 1)
  updateServices(db, { exchangeKey: replacement })
  await fx.refresh(true)
  assert.equal(calls, 2)
  assert.equal(fx.status().invalidKey, false)
  assert.equal(fx.status().rates.USD, 8)
  const interrupted = rateService(db, async () => {
    calls++
    updateServices(db, { exchangeKey: null })
    return new Response(null, { status: 429, headers: { 'Retry-After': '0' } })
  })
  await interrupted.refresh(true)
  assert.equal(calls, 3)
  assert.equal(interrupted.status().configured, false)
  assert.equal(interrupted.status().error, undefined)
  assert.equal(interrupted.status().rates.USD, 8)
})

test('添加标准货币后同步完整报价，过期币种保留缓存，手动覆盖与三位小数原币付款独立', async (t) => {
  const db = configuredStore()
  const urls: string[] = []
  let stale = false
  const fx = rateService(db, async (url) => {
    urls.push(String(url))
    return Response.json({
      ...data,
      rates: { ...data.rates, KWD: 0.04, THB: 5, XYZ: 1 },
      stale: { KWD: stale },
    })
  })
  const app = await api(db, false, fx)
  t.after(async () => {
    await app.close()
    db.close()
  })
  const { setupAccount } = await import('./setup.ts')
  const headers = await setupAccount(app)
  const set = (tracked: string[], rates: Record<string, number>) =>
    app.inject({
      method: 'PUT',
      url: '/api/settings',
      headers,
      payload: { ...defaults, tracked, rates },
    })
  assert.equal((await set(['XYZ'], { CNY: 1 })).statusCode, 400)
  assert.equal((await set(['THB', 'KWD'], { CNY: 1, THB: 0.22 })).statusCode, 200)
  await fx.refresh(true)
  assert.deepEqual(urls, ['https://api.exchangerate.dev/v1/latest/CNY'])
  assert.equal(fx.status().rates.THB, 0.2)
  assert.equal(rateFor(db.settings(), 'THB', fx.status()), 0.22)
  assert.equal(fx.status().rates.XYZ, undefined)
  assert.equal((await set(['THB', 'KWD'], { CNY: 1 })).statusCode, 200)
  assert.equal(rateFor(db.settings(), 'THB', fx.status()), 0.2)
  const payload = { name: 'Plan', currency: 'KWD', amount: 1.123, due: '2025-01-01' }
  const create = await app.inject({ method: 'POST', url: '/api/items', headers, payload })
  assert.equal(create.statusCode, 201)
  const payment = await app.inject({
    method: 'POST',
    url: '/api/items/' + create.json().id + '/payments',
    headers,
    payload: { due: payload.due, paid: payload.due, amount: payload.amount },
  })
  assert.equal(payment.statusCode, 201)
  assert.equal(payment.json().amount, 1.123)
  assert.equal(payment.json().cny, 28.08)
  stale = true
  await fx.refresh(true)
  assert.equal(fx.status().rates.KWD, 25)
  assert.deepEqual(fx.status().retained, ['KWD'])
  assert.equal(
    (
      await app.inject({
        method: 'POST',
        url: '/api/items',
        headers,
        payload: { ...payload, currency: 'CNY' },
      })
    ).statusCode,
    400,
  )
})
