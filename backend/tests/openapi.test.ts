import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { api } from '../src/app.ts'
import { openStore } from '../src/database/store.ts'
import { setupAccount } from './setup.ts'

test('接口说明沿用账本鉴权，只描述已注册 API 和公开的参数结构', async (t) => {
  const store = openStore(':memory:')
  const app = await api(store)
  t.after(async () => {
    await app.close()
    store.close()
  })
  const url = '/api/openapi.json'
  assert.equal((await app.inject(url)).statusCode, 401)
  const headers = await setupAccount(app)
  const readKey = randomBytes(24).toString('hex')
  const smtpPass = randomBytes(24).toString('hex')
  const config = await app.inject({
    url: '/api/admin/config',
    method: 'PATCH',
    headers,
    payload: {
      readKey,
      smtpPass,
      smtpUser: 'user',
      smtpFrom: 'test@example.org',
      smtpHost: 'mail.example.org',
    },
  })
  assert.equal(config.statusCode, 200)
  const result = await app.inject({ url, headers })
  assert.equal(result.statusCode, 200)
  assert.equal(result.headers['cache-control'], 'no-store')
  assert.ok(!result.body.includes(readKey) && !result.body.includes(smtpPass))
  const { paths, openapi } = result.json()
  assert.match(openapi, /^3\./)
  assert.ok(Object.keys(paths).every((p) => p.startsWith('/api/') && !p.includes('*')))
  assert.deepEqual(paths['/api/health/ready'].get.security, [])
  assert.deepEqual(paths['/api/admin/config'].get.security, [{ session: [] }])
  assert.equal(paths[url], undefined)
  const post = paths['/api/items'].post
  assert.ok(post.responses['201'])
  const schema = post.requestBody.content['application/json'].schema
  assert.equal(schema.properties.backfill.type, 'boolean')
  assert.deepEqual(schema.required, ['name'])
  assert.ok(paths['/api/items/{id}/payments'].post.responses['201'])
  assert.deepEqual(paths['/api/payments/{id}'].delete.responses['204'], { description: '已删除' })
  assert.deepEqual(paths['/api/events'].get.parameters.map((p: { name: string }) => p.name).sort(), [
    'end',
    'start',
  ])
  const withKey = await app.inject({ url, headers: { 'x-api-key': readKey } })
  assert.equal(withKey.statusCode, 200)
  assert.deepEqual(withKey.json(), result.json())
})
