import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { latestRates } from '../src/modules/exchange/provider.ts'
const key = randomUUID()
const latestUsd = latestRates.bind(null, 'USD', key)
const limited = (seconds: string) =>
  new Response(null, { status: 429, headers: { 'Retry-After': seconds } })

test('missing key makes no request, 401 stops on the first response', async () => {
  let calls = 0
  const request = async () => {
    calls++
    return new Response(null, { status: 401 })
  }
  await assert.rejects(latestUsd(request), /exchangerate\.dev API key is missing or not valid/)
  assert.equal(calls, 1)
  await assert.rejects(latestRates('USD', '', request), /missing or not valid/)
  assert.equal(calls, 1)
})

test('429 waits Retry-After seconds before repeating the same authenticated GET', async () => {
  const events: (string | number)[] = []
  const result = await latestUsd(
    async (url, init) => {
      assert.equal(url, 'https://api.exchangerate.dev/v1/latest/USD?symbols=EUR,GBP')
      assert.equal(init?.method, 'GET')
      assert.ok(new Headers(init?.headers).get('authorization') === 'Bearer ' + key)
      events.push('GET')
      if (events.length === 1) return limited('3')
      return Response.json({ base: 'USD', rates: { EUR: 0.91, GBP: 0.79 } })
    },
    async (ms) => {
      events.push(ms)
    },
  )
  assert.deepEqual(events, ['GET', 3000, 'GET'])
  assert.deepEqual(result.rates, { EUR: 0.91, GBP: 0.79 })
})

test('429 caps retries at two and refuses excessive or invalid waits', async () => {
  for (const [seconds, expected] of [
    ['60', /after 2 retries/],
    ['61', /61 seconds/],
    ['bad', /valid Retry-After/],
  ] as const) {
    let calls = 0
    const waits: number[] = []
    await assert.rejects(
      latestUsd(
        async () => {
          calls++
          return limited(seconds)
        },
        async (ms) => {
          waits.push(ms)
        },
      ),
      expected,
    )
    assert.equal(calls, seconds === '60' ? 3 : 1)
    assert.deepEqual(waits, seconds === '60' ? [60000, 60000] : [])
  }
})
