import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { api } from '../src/app.ts'
import { openStore } from '../src/database/store.ts'
import { services, updateServices, digestKey } from '../src/config/services.ts'
import { defaults, blank } from '../src/domain/model.ts'
import { makePayment } from '../src/modules/payment/factory.ts'
import { notice } from '../src/modules/notification/reminders.ts'
import { setupAccount } from './setup.ts'
import { backupService } from '../src/modules/backup/service.ts'

const device = { language: 'zh-TW', ios: true } as const
const passphrase = randomUUID()
function source() {
  const db = openStore(':memory:')
  const item = { ...blank('subscription', '2026-10-12'), id: 'test', name: 'My Music', amount: 34.01 }
  db.save(item)
  db.pay(makePayment(item, item.due, item.due, 34.01, 1, false))
  db.set('exchange', JSON.stringify({ rates: { USD: 7.12 }, checkedAt: 1000 }))
  db.set(
    'settings',
    JSON.stringify({ ...defaults, email: 'test@example.org', rates: { CNY: 1, EUR: 8.12345 } }),
  )
  db.set('lastRun', '2026-12-01')
  updateServices(db, {
    smtpHost: 'smtp.example.org',
    smtpFrom: 'mail@example.org',
    smtpUser: 'user',
    smtpPass: randomUUID(),
    readKey: randomUUID(),
    writeKey: randomUUID(),
    exchangeKey: randomUUID(),
    barkKey: randomUUID(),
    telegramToken: '23:' + randomUUID(),
    telegramChat: '-123',
    scmaxKey: 'scx-779-' + randomUUID(),
  })
  notice(db, 'test:bill:2026-12-12:1', '音乐', '续费提醒', new Date())
  return db
}
test('跨实例完整迁移包含服务密钥与设备偏好，保留目标登录密码，预览只读并绑定会话', async (t) => {
  const db = source(),
    target = openStore(':memory:')
  const a = await api(db),
    b = await api(target)
  t.after(async () => {
    await a.close()
    await b.close()
    db.close()
    target.close()
  })
  const password = randomUUID(),
    dest = randomUUID(),
    key = randomUUID()
  const headers = await setupAccount(a, password),
    to = await setupAccount(b, dest)
  updateServices(db, { readKey: key })
  const prefix = '/api/admin/backup/'
  const create = async (pass: string) =>
    a.inject({
      url: prefix + 'export',
      method: 'POST',
      headers,
      payload: { password, passphrase: pass, device },
    })
  assert.equal((await create(password)).statusCode, 400)
  assert.equal(
    (
      await a.inject({
        url: prefix + 'export',
        method: 'POST',
        headers: { 'x-api-key': key },
        payload: {},
      })
    ).statusCode,
    403,
  )
  const res = await create(passphrase)
  assert.equal(res.statusCode, 200, res.statusCode === 200 ? '' : res.body)
  const file = res.json()
  assert.equal(file.version, 1)
  for (const value of [
    password,
    passphrase,
    db.get('hash')!,
    services(db).smtpPass,
    services(db).scmaxKey,
    'My Music',
  ])
    assert.ok(!res.body.includes(value))
  const preview = await b.inject({
    url: prefix + 'preview',
    method: 'POST',
    headers: to,
    payload: { password: dest, passphrase, file },
  })
  assert.equal(preview.statusCode, 200)
  const { token, items, payments, notices, apiKeys } = preview.json()
  assert.deepEqual([items, payments, notices, apiKeys], [1, 1, 1, 2])
  assert.ok(!preview.body.includes(services(db).smtpPass))
  assert.equal(target.items().length, 0)
  const hash = target.get('hash')
  const login = () =>
    b.inject({
      url: '/api/login',
      method: 'POST',
      headers: { 'x-subly': '1' },
      payload: { password: dest },
    })
  const other = await login()
  const restore = (cookie: string, confirm = true) =>
    b.inject({
      url: prefix + 'restore',
      method: 'POST',
      headers: { ...to, cookie },
      payload: { token, confirm },
    })
  assert.equal((await restore('subly_session=' + other.cookies[0].value)).statusCode, 409)
  assert.equal((await restore(to.cookie, false)).statusCode, 400)
  assert.deepEqual((await restore(to.cookie)).json(), { ok: true, device })
  assert.equal((await restore(to.cookie)).statusCode, 401)
  assert.equal(target.get('hash'), hash)
  assert.equal((await login()).statusCode, 200)
  assert.deepEqual(target.items(), db.items())
  assert.deepEqual(target.payments(), db.payments())
  assert.deepEqual(target.notices(), db.notices())
  assert.deepEqual(services(target), services(db))
  assert.equal(services(target).readKey, digestKey(key))
  assert.deepEqual(target.settings(), db.settings())
  assert.equal(target.get('lastRun'), db.get('lastRun'))
  assert.deepEqual(JSON.parse(target.get('exchange')!), JSON.parse(db.get('exchange')!))
  assert.equal((await b.inject({ url: '/api/state', headers: { 'x-api-key': key } })).statusCode, 200)
})
test('拒绝错误口令、篡改和过期预览，数据库写入失败时整体回滚，凭证不得重放', async (t) => {
  const db = source()
  t.after(() => db.close())
  const service = backupService(db)
  t.after(() => service.clear())
  const file = await service.create(device, passphrase)
  await assert.rejects(service.preview(file, 'not-the-passphrase', 's'), /口令错误/)
  const changed = {
    ...file,
    ciphertext: (file.ciphertext[0] === 'a' ? 'b' : 'a') + file.ciphertext.slice(1),
  }
  await assert.rejects(service.preview(changed, passphrase, 's'), /口令错误/)
  const first = await service.preview(file, passphrase, 's')
  db.save({ ...db.items()[0], name: 'new name' })
  assert.throws(() => service.restore(first.token, 's'), /账本已发生变化/)
  const next = await service.preview(file, passphrase, 's')
  db.sqlite.exec(
    "CREATE TRIGGER reject_pay BEFORE INSERT ON payments BEGIN SELECT RAISE(ABORT, 'blocked'); END",
  )
  assert.throws(() => service.restore(next.token, 's'), /blocked/)
  assert.equal(db.items()[0].name, 'new name')
  assert.equal(db.notices().length, 1)
  assert.equal(db.payments().length, 1)
  assert.throws(() => service.restore(next.token, 's'), /重新预览/)
})
