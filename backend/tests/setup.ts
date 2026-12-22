import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'

export async function setupAccount(app: FastifyInstance, password: string = randomUUID()) {
  const result = await app.inject({
    url: '/api/login',
    method: 'POST',
    headers: { 'x-subly': '1' },
    payload: { setup: true, password },
  })
  assert.equal(result.statusCode, 200)
  return { cookie: result.cookies[0].name + '=' + result.cookies[0].value, 'x-subly': '1' }
}
