import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { setupAccount } from './setup.ts'
import { api } from '../src/app.ts'
import { openStore } from '../src/database/store.ts'

const read = randomUUID()
const write = randomUUID()
const front = 'https://app.example.org'
async function fixture(t: TestContext) {
  const password = randomUUID()
  const store = openStore(':memory:')
  const app = await api(store)
  const headers = await setupAccount(app, password)
  const saved = await app.inject({
    url: '/api/admin/config',
    method: 'PATCH',
    headers,
    payload: { readKey: read, writeKey: write, origins: [front] },
  })
  assert.equal(saved.statusCode, 200)
  t.after(async () => {
    await app.close()
    if (store.sqlite.open) store.close()
  })
  const call = (
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT' | 'OPTIONS',
    path: string,
    key?: string,
    payload?: object,
    extra: Record<string, string> = {},
  ) =>
    app.inject({
      method,
      url: '/api/' + path,
      headers: { ...(key ? { authorization: 'Bearer ' + key } : {}), ...extra },
      payload,
    })
  return { app, store, call, password }
}

test('只读、读写和会话权限相互独立，密钥、跨域和预检检查', async (t) => {
  const { call, password } = await fixture(t)
  assert.equal((await call('GET', 'state?api_key=' + read)).statusCode, 401)
  assert.equal((await call('GET', 'state', read)).statusCode, 200)
  assert.equal(
    (await call('GET', 'state', undefined, undefined, { 'x-api-key': write })).statusCode,
    200,
  )
  assert.equal((await call('GET', 'state', read, undefined, { 'x-api-key': write })).statusCode, 401)
  assert.equal((await call('POST', 'read', read)).statusCode, 403)
  assert.equal((await call('POST', 'read', write)).statusCode, 200)
  assert.equal((await call('PUT', 'password', write, {})).statusCode, 403)
  assert.equal((await call('POST', 'login', write, {})).statusCode, 403)
  const preflight = await call('OPTIONS', 'login', undefined, undefined, {
    origin: front,
    'access-control-request-method': 'POST',
  })
  assert.equal(preflight.statusCode, 204)
  assert.equal(preflight.headers['access-control-allow-origin'], front)
  assert.equal(preflight.headers['access-control-allow-credentials'], 'true')
  const blocked = await call('OPTIONS', 'state', undefined, undefined, { origin: front + '.invalid' })
  assert.equal(blocked.statusCode, 403)
  assert.equal(blocked.headers['access-control-allow-origin'], undefined)
  const headers = { 'x-subly': '1', origin: front, 'sec-fetch-site': 'cross-site' }
  const login = await call('POST', 'login', undefined, { password }, headers)
  assert.equal(login.statusCode, 200)
  const cookie = login.cookies[0].name + '=' + login.cookies[0].value
  assert.equal((await call('GET', 'state', randomUUID(), undefined, { cookie })).statusCode, 401)
  assert.equal((await call('POST', 'read', undefined, {}, { ...headers, cookie })).statusCode, 200)
  assert.equal(
    (await call('POST', 'read', undefined, {}, { ...headers, cookie, origin: front + '.invalid' }))
      .statusCode,
    403,
  )
  assert.equal((await call('POST', 'read', undefined, {}, { cookie })).statusCode, 403)
})
test('域名预览要求登录或只读密钥，拒绝协议、私有地址和额外查询行', async (t) => {
  const { call, store } = await fixture(t)
  const path = 'domains/lookup?host='
  assert.equal((await call('GET', path + 'example.com')).statusCode, 401)
  for (const invalid of ['https://example.com', '127.0.0.1', 'a.cn\r\nb.cn']) {
    assert.equal((await call('GET', path + encodeURIComponent(invalid), read)).statusCode, 400)
  }
  const preview = await call('GET', path + 'sub.example.com', read)
  assert.equal(preview.statusCode, 200)
  assert.match(preview.json().error, /主域名/)
  assert.equal(store.items().length, 0)
})
test('数据库异常时存活探针保持正常，就绪返回 503，错误编号和响应头一致', async (t) => {
  const { call, store } = await fixture(t)
  for (const route of ['health', 'health/live', 'health/ready']) {
    const result = await call('GET', route)
    assert.equal(result.statusCode, 200)
    assert.deepEqual(result.json(), { status: 'ok' })
  }
  const bad = await call('POST', 'items', write, {})
  assert.equal(bad.statusCode, 400)
  assert.equal(bad.json().code, 'VALIDATION_ERROR')
  assert.equal(bad.json().requestId, bad.headers['x-request-id'])
  store.close()
  assert.equal((await call('GET', 'health/live')).statusCode, 200)
  const fail = await call('GET', 'health/ready')
  assert.equal(fail.statusCode, 503)
  assert.equal(fail.json().code, 'UNAVAILABLE')
  assert.equal(fail.json().requestId, fail.headers['x-request-id'])
  const internal = await call('GET', 'state', read)
  assert.equal(internal.statusCode, 500)
  assert.equal(internal.json().code, 'INTERNAL_ERROR')
  assert.doesNotMatch(internal.body, /SQLite|stack|closed/i)
})
test('结构化日志使用固定路由，不记录密钥、参数、请求正文或外部请求编号', () => {
  const marker = randomUUID()
  const script = `
  import {openStore} from './src/database/store.ts'
  import {api} from './src/app.ts'
  const db=openStore(':memory:')
  const app=await api(db,true)
  const value=process.env.MARKER
  const login=await app.inject({method:'POST',url:'/api/login',headers:{'x-subly':'1'},payload:{setup:true,password:value}})
  await app.inject({method:'PATCH',url:'/api/admin/config',headers:{'x-subly':'1',cookie:'subly_session='+login.cookies[0].value},payload:{writeKey:value}})
  await app.inject({method:'PUT',url:'/api/items/'+value+'?q='+value,headers:{authorization:'Bearer '+value,'x-request-id':value,cookie:'secret='+value},payload:{name:value}})
  await app.close()
  db.close()
 `
  const logs = execFileSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    cwd: resolve(import.meta.dirname, '..'),
    env: { LOG_LEVEL: 'info', MARKER: marker },
  })
  assert.ok(!logs.includes(marker))
  assert.match(logs, /items\/:id/)
  assert.match(logs, /reqId/)
})

test('REST 资源涵盖创建、部分更新、付款、通知、日历、报表和删除', async (t) => {
  const { call, store } = await fixture(t)
  const get = (path: string) => call('GET', path, read)
  const due = '2025-08-01'
  const item = await call('POST', 'items', write, { name: '测试订阅', amount: 13, due, mode: 'manual' })
  assert.equal(item.statusCode, 201)
  const id = item.json().id
  const path = 'items/' + id
  assert.equal(item.headers.location, '/api/' + path)
  assert.equal((await get('items?kind=subscription&status=active')).json().length, 1)
  assert.equal((await get('items?kind=server')).json().length, 0)
  assert.equal((await get(path)).json().name, '测试订阅')
  assert.equal((await call('PATCH', path, read, { amount: 21 })).statusCode, 403)
  assert.equal((await call('PATCH', path, write, { amount: 21 })).json().amount, 21)
  assert.equal((await call('PATCH', path, write, { id: randomUUID() })).statusCode, 400)
  assert.equal((await get('events?start=' + due + '&end=' + due)).json()[0].item.amount, 21)
  assert.equal((await get('events?start=2020-01-01&end=2025-12-31')).statusCode, 400)
  const pay = () => call('POST', path + '/payments', write, { due, paid: due, amount: 22 })
  const result = await pay()
  assert.equal(result.statusCode, 201)
  assert.equal((await pay()).statusCode, 409)
  const payment = 'payments/' + result.json().id
  assert.equal((await get(path + '/payments')).json().length, 1)
  assert.equal((await get(payment)).json().amount, 22)
  assert.equal((await call('PATCH', payment, write, { amount: 17 })).json().cny, 17)
  assert.equal((await get('reports/2025')).json().paid, 17)
  assert.equal((await call('PATCH', 'settings', write, { name: '测试用户' })).statusCode, 200)
  assert.equal((await get('settings')).json().name, '测试用户')
  assert.equal((await get('rates')).json().effective.CNY, 1)
  const key = id + ':bill:' + due + ':7'
  store.notify({
    key,
    title: '测试',
    message: '提醒',
    created: new Date().toISOString(),
    read: false,
    mail: 'off',
    attempts: 0,
    nextTry: 0,
  })
  const notice = 'notices/' + encodeURIComponent(key)
  assert.equal((await get(notice)).json().read, false)
  assert.equal((await call('PATCH', notice, write, { read: true })).json().read, true)
  assert.equal((await get('notices?read=false')).json().length, 0)
  assert.equal((await call('DELETE', path, write)).statusCode, 200)
  assert.equal((await get(path)).statusCode, 404)
  assert.equal((await get('payments?itemId=' + id)).json().length, 1)
  assert.equal((await call('DELETE', payment, write)).statusCode, 204)
  assert.equal((await get(payment)).statusCode, 404)
})

test('拒绝太短或重复的密钥、通配符来源及不安全的跨站会话配置', async (t) => {
  const store = openStore(':memory:')
  t.after(() => store.close())
  const app = await api(store)
  t.after(() => app.close())
  const password = randomUUID()
  const headers = await setupAccount(app, password)
  const save = (payload: object) =>
    app.inject({ url: '/api/admin/config', method: 'PATCH', headers, payload })
  for (const [patch, error] of [
    [{ writeKey: 'short' }, /32/],
    [{ writeKey: write, readKey: write }, /必须不同/],
    [{ origins: ['*'] }, /HTTP/],
    [{ origins: [front], sameSite: 'none', secure: false }, /HTTPS/],
  ] as const) {
    const result = await save(patch)
    assert.equal(result.statusCode, 400)
    assert.match(result.json().error, error)
  }
  assert.equal((await save({ origins: [front], sameSite: 'none', secure: true })).statusCode, 200)
  const login = await app.inject({
    method: 'POST',
    url: '/api/login',
    headers: { 'x-subly': '1', origin: front, 'sec-fetch-site': 'cross-site' },
    payload: { password },
  })
  assert.match(String(login.headers['set-cookie']), /SameSite=None/i)
  assert.match(String(login.headers['set-cookie']), /Secure/i)
})
