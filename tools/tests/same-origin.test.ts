import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import fastifyStatic from '@fastify/static'
import { resolve } from 'node:path'
import { api } from '../../backend/src/app.ts'
import { openStore } from '../../backend/src/database/store.ts'

const read = randomUUID()
const front = 'https://app.example.org'
test('默认同域模式保留网页和会话，未启用的密钥不能访问 API', async (t) => {
  const store = openStore(':memory:')
  const app = await api(store)
  t.after(async () => {
    await app.close()
    store.close()
  })
  await app.register(fastifyStatic, { root: resolve(import.meta.dirname, '../../frontend/public') })
  assert.equal((await app.inject('/openai.svg')).statusCode, 200)
  assert.equal((await app.inject('/api/health')).statusCode, 200)
  assert.equal((await app.inject('/api/items')).statusCode, 401)
  assert.equal((await app.inject({ url: '/api/items', headers: { 'x-api-key': read } })).statusCode, 401)
  assert.equal(
    (await app.inject({ method: 'OPTIONS', url: '/api/items', headers: { origin: front } })).statusCode,
    403,
  )
  const login = await app.inject({
    method: 'POST',
    url: '/api/login',
    headers: { origin: 'http://127.0.0.1:4319', host: '127.0.0.1:4319', 'x-subly': '1' },
    payload: { password: randomUUID(), setup: true },
  })
  assert.equal(login.statusCode, 200)
  assert.match(String(login.headers['set-cookie']), /SameSite=Strict/i)
  const cookie = login.cookies[0].name + '=' + login.cookies[0].value
  assert.equal((await app.inject({ url: '/api/items', headers: { cookie } })).statusCode, 200)
  const missing = await app.inject({ url: '/api/missing', headers: { cookie } })
  assert.equal(missing.statusCode, 404)
  assert.equal(missing.json().code, 'NOT_FOUND')
})
