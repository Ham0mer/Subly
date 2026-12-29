import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { mkdtempSync, unlinkSync, rmdirSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { api } from '../src/app.ts'
import {
  digestKey,
  serviceInfo,
  services,
  storedConfig,
  updateServices,
} from '../src/config/services.ts'
import { openStore } from '../src/database/store.ts'
import { setupAccount } from './setup.ts'

const url = '/api/admin/config'
const browser = { 'x-subly': '1' }
const origin = 'https://front.example.org'
const smtp = {
  smtpHost: 'smtp.example.org',
  smtpFrom: 'mail@example.org',
  smtpUser: 'mail@example.org',
  smtpPort: 587,
}

test('七项凭据分别支持保留和显式清除，备份只接受存储格式', (t) => {
  const store = openStore(':memory:')
  t.after(() => store.close())
  const secrets = {
    smtpPass: randomUUID(),
    readKey: randomUUID(),
    writeKey: randomUUID(),
    exchangeKey: randomUUID(),
    barkKey: randomUUID(),
    telegramToken: '123:' + randomUUID(),
    scmaxKey: 'scx-1-' + randomUUID(),
  }
  const saved = updateServices(store, { ...smtp, ...secrets, telegramChat: '-123' })
  assert.deepEqual(storedConfig.parse(saved), saved)
  assert.equal(storedConfig.safeParse({ ...saved, readKey: secrets.readKey }).success, false)
  assert.equal(storedConfig.safeParse({ ...saved, telegramChat: '' }).success, false)
  assert.deepEqual(updateServices(store, { barkKey: undefined, smtpPort: smtp.smtpPort }), saved)
  const cleared = updateServices(store, { barkKey: null, smtpPass: null })
  assert.deepEqual(cleared, { ...saved, barkKey: '', smtpPass: '' })
  const result = updateServices(
    store,
    Object.fromEntries(Object.keys(secrets).map((key) => [key, null])),
  )
  assert.deepEqual(storedConfig.parse(result), result)
  for (const key of Object.keys(secrets) as (keyof typeof secrets)[]) {
    assert.equal(serviceInfo(saved)[key], true)
    assert.equal(serviceInfo(result)[key], false)
    assert.equal(result[key], '')
  }
})

async function fixture(t: TestContext) {
  const store = openStore(':memory:')
  const app = await api(store)
  t.after(async () => {
    await app.close()
    store.close()
  })
  const password = randomUUID()
  const headers = await setupAccount(app, password)
  const patch = (payload: object) => app.inject({ method: 'PATCH', url, headers, payload })
  return { store, app, password, headers, patch }
}

test('生产环境忽略旧变量，只有第一次设密能成功，重开 SQLite 后仍可用原密码和配置', async (t) => {
  const old = randomUUID()
  const legacy = {
    SUBLY_PASSWORD: old,
    SUBLY_API_KEY: old,
    SUBLY_READONLY_API_KEY: randomUUID(),
    EXCHANGERATE_API_KEY: old,
    SMTP_HOST: smtp.smtpHost,
    SMTP_PORT: '587',
    SMTP_USER: smtp.smtpUser,
    SMTP_FROM: smtp.smtpFrom,
    SMTP_PASS: old,
    COOKIE_SECURE: 'true',
    COOKIE_SAMESITE: 'none',
    SUBLY_CORS_ORIGINS: origin,
  }
  for (const [name, value] of Object.entries(legacy)) {
    const previous = process.env[name]
    process.env[name] = value
    t.after(() => {
      if (previous === undefined) delete process.env[name]
      else process.env[name] = previous
    })
  }
  const dir = mkdtempSync(join(tmpdir(), 'subly-config-'))
  const file = join(dir, 'ledger.sqlite')
  let store = openStore(file)
  let app = await api(store)
  t.after(async () => {
    await app.close()
    if (store.sqlite.open) store.close()
    unlinkSync(file)
    rmdirSync(dir)
  })
  const login = (password: string, setup = false) =>
    app.inject({ url: '/api/login', method: 'POST', headers: browser, payload: { password, setup } })
  assert.deepEqual((await app.inject('/api/session')).json(), { authenticated: false, setup: true })
  assert.equal((await app.inject(url)).statusCode, 401)
  assert.equal(
    (await app.inject({ url, method: 'PATCH', headers: browser, payload: smtp })).statusCode,
    401,
  )
  assert.equal((await login(old)).statusCode, 400)
  assert.equal((await login('short', true)).statusCode, 400)
  const candidates = [randomUUID(), randomUUID()]
  const attempts = await Promise.all(candidates.map((value) => login(value, true)))
  assert.equal(attempts.filter((r) => r.statusCode === 200).length, 1)
  const i = attempts.findIndex((r) => r.statusCode === 200)
  const winner = attempts[i]
  assert.doesNotMatch(String(winner.headers['set-cookie']), /; Secure/i)
  assert.match(String(winner.headers['set-cookie']), /SameSite=Strict/i)
  assert.ok(!store.get('hash')!.includes(candidates[i]))
  const headers = { ...browser, cookie: 'subly_session=' + winner.cookies[0].value }
  const initial = (await app.inject({ url, headers })).json()
  assert.deepEqual(initial, {
    mailEnabled: true,
    barkEnabled: true,
    telegramEnabled: true,
    scmaxEnabled: true,
    telegramChat: '',
    barkKey: false,
    telegramToken: false,
    scmaxKey: false,
    smtpHost: '',
    smtpFrom: '',
    smtpUser: '',
    smtpPort: 465,
    smtpPass: false,
    exchangeKey: false,
    readKey: false,
    writeKey: false,
    origins: [],
    sameSite: 'strict',
    secure: false,
  })
  for (const key of [old, legacy.SUBLY_READONLY_API_KEY]) {
    assert.equal(
      (await app.inject({ url: '/api/state', headers: { 'x-api-key': key } })).statusCode,
      401,
    )
  }
  assert.equal((await app.inject({ url, method: 'OPTIONS', headers: { origin } })).statusCode, 403)
  const key = randomUUID()
  assert.equal(
    (await app.inject({ url, method: 'PATCH', headers, payload: { ...smtp, readKey: key } })).statusCode,
    200,
  )
  await app.close()
  store.close()
  store = openStore(file)
  app = await api(store)
  assert.deepEqual((await app.inject('/api/session')).json(), { authenticated: false, setup: false })
  assert.equal((await app.inject({ url, headers })).statusCode, 401)
  assert.equal((await login(old, true)).statusCode, 400)
  assert.equal((await login(old)).statusCode, 400)
  assert.equal((await login(candidates[1 - i])).statusCode, 400)
  assert.equal((await login(candidates[i])).statusCode, 200)
  const restored = await app.inject({ url: '/api/state', headers: { 'x-api-key': key } })
  assert.equal(restored.statusCode, 200)
  assert.equal(restored.json().smtp, true)
  assert.equal(restored.json().fx.configured, false)
})

test('服务配置只允许网页会话操作，外部密钥即时生效、替换和撤销，导出不含管理数据', async (t) => {
  const { app, store, headers, patch } = await fixture(t)
  const readKey = randomUUID(),
    writeKey = randomUUID(),
    exchangeKey = randomUUID(),
    smtpPass = randomUUID()
  const result = await patch({ ...smtp, readKey, writeKey, exchangeKey, smtpPass })
  assert.equal(result.statusCode, 200)
  assert.equal(result.headers['cache-control'], 'no-store')
  for (const name of ['readKey', 'writeKey', 'exchangeKey', 'smtpPass'])
    assert.equal(result.json()[name], true)
  const raw = store.get('services')!
  for (const key of [readKey, writeKey]) {
    assert.ok(!raw.includes(key) && raw.includes(digestKey(key)))
    const auth = { ...headers, 'x-api-key': key }
    assert.equal((await app.inject({ url: '/api/state', headers: auth })).statusCode, 200)
    assert.equal((await app.inject({ url, headers: auth })).statusCode, 403)
    assert.equal(
      (await app.inject({ url, method: 'PATCH', headers: auth, payload: { smtpPass: null } }))
        .statusCode,
      403,
    )
  }
  for (const path of [url, '/api/export', '/api/state', '/api/settings', '/api/rates']) {
    const response = await app.inject({ url: path, headers })
    assert.equal(response.statusCode, 200)
    for (const value of [
      readKey,
      writeKey,
      digestKey(readKey),
      digestKey(writeKey),
      exchangeKey,
      smtpPass,
      store.get('hash')!,
    ]) {
      assert.ok(!response.body.includes(value) && !result.body.includes(value))
    }
    if (path !== url)
      assert.doesNotMatch(
        response.body,
        /smtpHost|smtpUser|example.org|exchangeKey|smtpPass|readKey|writeKey/,
      )
  }
  assert.equal((await patch({ readKey: writeKey })).statusCode, 400)
  assert.equal((await patch({ smtpHost: 'other.example.org' })).statusCode, 400)
  assert.equal((await patch({ smtpFrom: 'other@example.org' })).statusCode, 200)
  assert.ok(services(store).smtpPass === smtpPass)
  const next = randomUUID()
  const saved = await patch({ readKey: next, writeKey: null, smtpPass: null, exchangeKey: null })
  assert.equal(saved.statusCode, 200)
  for (const name of ['writeKey', 'exchangeKey', 'smtpPass']) assert.equal(saved.json()[name], false)
  for (const key of [readKey, writeKey, next]) {
    assert.equal(
      (await app.inject({ url: '/api/state', headers: { 'x-api-key': key } })).statusCode,
      key === next ? 200 : 401,
    )
  }
})

test('访问来源和 Cookie 组合在事务内校验，修改策略后更新当前会话并让其他会话失效', async (t) => {
  const { app, headers, password, patch } = await fixture(t)
  const other = await app.inject({
    url: '/api/login',
    method: 'POST',
    headers: browser,
    payload: { password },
  })
  for (const invalid of [
    { origins: ['*'] },
    { origins: [origin + '/foo'] },
    { origins: ['https://example.org@bad.example.org'] },
    { sameSite: 'none', secure: true },
    { sameSite: 'none', origins: [origin] },
    { smtpHost: 'smtp.example.org' },
    { smtpPort: 0 },
    { readKey: 'short' },
    { exchangeKey: 'no spaces' },
    { readKey: randomUUID(), unrelated: true },
  ])
    assert.equal((await patch(invalid)).statusCode, 400)
  assert.equal((await app.inject({ url, headers })).json().readKey, false)
  const preflight = () => app.inject({ url, method: 'OPTIONS', headers: { origin } })
  assert.equal((await preflight()).statusCode, 403)
  const saved = await patch({ origins: [origin + '/', origin], secure: true, sameSite: 'none' })
  assert.equal(saved.statusCode, 200)
  assert.deepEqual(saved.json().origins, [origin])
  assert.match(String(saved.headers['set-cookie']), /; Secure/i)
  assert.match(String(saved.headers['set-cookie']), /SameSite=None/i)
  assert.equal((await preflight()).statusCode, 204)
  assert.equal((await app.inject({ url, headers })).statusCode, 401)
  headers.cookie = 'subly_session=' + saved.cookies[0].value
  assert.equal((await app.inject({ url, headers })).statusCode, 200)
  assert.equal(
    (await app.inject({ url, headers: { cookie: 'subly_session=' + other.cookies[0].value } }))
      .statusCode,
    401,
  )
  assert.equal((await patch({ origins: [], sameSite: 'strict', secure: false })).statusCode, 200)
  assert.equal((await preflight()).statusCode, 403)
})
