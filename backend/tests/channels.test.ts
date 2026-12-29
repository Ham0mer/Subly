import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { openStore } from '../src/database/store.ts'
import { updateServices } from '../src/config/services.ts'
import { blank, defaults } from '../src/domain/model.ts'
import { collect, deliver } from '../src/modules/notification/reminders.ts'
import { noticeService } from '../src/modules/notification/service.ts'
import { makePayment } from '../src/modules/payment/factory.ts'
import { api } from '../src/app.ts'
import { setupAccount } from './setup.ts'

const keys = {
  barkKey: randomUUID(),
  telegramToken: '123:' + randomUUID(),
  telegramChat: '-123',
  scmaxKey: 'scx-52-' + randomUUID(),
}
const now = new Date('2026-12-20T02:00Z')
function fixture() {
  const store = openStore(':memory:')
  updateServices(store, { ...keys, smtpHost: 'smtp.example.org', smtpFrom: 'test@example.org' })
  store.set('settings', JSON.stringify({ ...defaults, email: 'to@example.org' }))
  store.save({ ...blank('subscription', '2026-12-21'), id: 'plan', name: 'Music' })
  collect(store, now)
  return store
}
test('四渠道独立投递，业务失败仅重试对应渠道，保留已读状态', async (t) => {
  const db = fixture()
  t.after(() => db.close())
  let emails = 0,
    telegram = 0,
    bark = 0,
    scmax = 0
  const mail = async () => {
    emails++
  }
  const request: typeof fetch = async (url, init) => {
    const body = JSON.parse(String(init?.body))
    assert.equal(init?.method, 'POST')
    assert.equal(init?.redirect, 'error')
    if (url === 'https://api.day.app/push') {
      assert.equal(body.device_key, keys.barkKey)
      assert.match(body.body, /Music/)
      bark++
      return Response.json({ code: 200 })
    }
    if (url === 'https://api.telegram.org/bot' + keys.telegramToken + '/sendMessage') {
      assert.equal(body.chat_id, keys.telegramChat)
      telegram++
      return Response.json({ ok: telegram > 1 })
    }
    assert.equal(url, 'https://52.max.ft07.com/v1/send')
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer ' + keys.scmaxKey)
    scmax++
    noticeService(db).markAllRead()
    return Response.json({ pushid: '1', message_id: '1' })
  }
  await deliver(db, now, mail, request)
  const n = db.notices()[0]
  assert.equal(n.read, true)
  assert.equal(n.mail, 'sent')
  assert.equal(n.push?.telegram?.status, 'pending')
  assert.equal(n.push?.bark?.status, 'sent')
  assert.equal(n.push?.scmax?.status, 'sent')
  await deliver(db, now, mail, request)
  await deliver(db, new Date(+now + 300000), mail, request)
  assert.equal(db.notices()[0].push?.telegram?.status, 'sent')
  assert.deepEqual([emails, bark, telegram, scmax], [1, 1, 2, 1])
})
test('多渠道同时待发时，已付账期全部停发，其他项目的同日提醒照常发送', async (t) => {
  const db = fixture()
  t.after(() => db.close())
  const item = db.item('plan')!
  db.save({ ...item, id: 'other', name: 'Books' })
  db.set('lastRun', '')
  collect(db, now)
  db.pay(makePayment(item, item.due, '2026-12-20', 1, 1, false))
  const messages: string[] = []
  await deliver(
    db,
    now,
    async (_to, _title, text) => {
      messages.push(text)
    },
    async (_url, init) => {
      messages.push(String(init?.body))
      return Response.json({ code: 200, ok: true, pushid: '1', message_id: '1' })
    },
  )
  assert.equal(messages.length, 4)
  for (const text of messages) {
    assert.match(text, /Books/)
    assert.doesNotMatch(text, /Music/)
  }
  const stopped = db.notices().find((n) => n.title.includes('Music'))!
  assert.equal(stopped.mail, 'off')
  assert.deepEqual(
    Object.values(stopped.push!).map((job) => job.status),
    ['off', 'off', 'off'],
  )
})

test('取消项目、暂停渠道及失败四次后停止投递，网络异常不暴露令牌', async (t) => {
  const db = fixture()
  t.after(() => db.close())
  updateServices(db, { barkEnabled: false, telegramToken: null, mailEnabled: false })
  let attempts = 0
  const fail = async () => {
    attempts++
    throw new Error(keys.scmaxKey)
  }
  for (const minutes of [0, 5, 35, 155, 200])
    await deliver(
      db,
      new Date(+now + minutes * 60000),
      async () => {
        throw new Error()
      },
      fail,
    )
  assert.equal(attempts, 4)
  assert.equal(db.notices()[0].push?.scmax?.status, 'failed')
  assert.equal(db.notices()[0].push?.bark?.status, 'off')
  await assert.rejects(noticeService(db).testPush('scmax', fail), /测试通知发送失败/)
  const other = fixture()
  t.after(() => other.close())
  other.remove('plan')
  await deliver(
    other,
    now,
    async () => {
      attempts++
    },
    fail,
  )
  assert.equal(attempts, 5)
  assert.equal(other.notices()[0].push?.telegram?.status, 'off')
})
test('推送配置脱敏，密钥调用不能测试渠道，未配置时拒绝请求', async (t) => {
  const db = openStore(':memory:')
  const app = await api(db)
  t.after(async () => {
    await app.close()
    db.close()
  })
  const headers = await setupAccount(app)
  const url = '/api/admin/notifications/test'
  const payload = { channel: 'telegram' }
  const writeKey = randomUUID()
  assert.equal((await app.inject({ url, headers, payload, method: 'POST' })).statusCode, 400)
  const saved = await app.inject({
    url: '/api/admin/config',
    method: 'PATCH',
    headers,
    payload: { ...keys, writeKey },
  })
  assert.equal(saved.json().barkKey, true)
  assert.equal(
    (await app.inject({ url, method: 'POST', headers: { 'x-api-key': writeKey }, payload })).statusCode,
    403,
  )
  for (const secret of [keys.barkKey, keys.telegramToken, keys.scmaxKey]) {
    assert.ok(!saved.body.includes(secret))
    assert.ok(!(await app.inject({ url: '/api/export', headers })).body.includes(secret))
  }
  assert.throws(() => updateServices(db, { scmaxKey: 'https://example.org' }))
  assert.throws(() => updateServices(db, { telegramChat: '' }))
})
