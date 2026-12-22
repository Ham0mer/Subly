import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setupAccount } from './setup.ts'
import { api } from '../src/app.ts'
import { openStore } from '../src/database/store.ts'

test('图标需登录，离线时本地三个库均可访问，禁止任意请求', async (t) => {
  const db = openStore(':memory:')
  const app = await api(db)
  t.after(async () => {
    await app.close()
    db.close()
  })
  assert.equal((await app.inject('/api/icons/catalog')).statusCode, 401)
  const login = await app.inject({
    url: '/api/login',
    method: 'POST',
    headers: { 'x-subly': '1' },
    payload: { password: 'a-test-password', setup: true },
  })
  const cookie = login.cookies[0].name + '=' + login.cookies[0].value
  const get = (route: string) => app.inject({ url: '/api/icons/' + route, headers: { cookie } })
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('offline')
  })
  assert.equal((await get('apps?region=cn&q=music')).statusCode, 503)
  assert.equal((await get('apps?region=us&q=https%3A%2F%2Fother.test')).statusCode, 400)
  assert.equal((await get('image/bogus')).statusCode, 404)
  const list = (await get('catalog')).json()
  for (const id of ['si:icloud', 'logos:openai-icon', 'lobe:tencentcloud']) {
    assert.ok(list[id])
    const file = await get('image/' + encodeURIComponent(id))
    assert.equal(file.statusCode, 200)
    assert.match(String(file.headers['content-type']), /^image\/svg\+xml/)
    assert.match(file.body, /<svg\b/)
  }
})

test('搜索名称、ID 和分享链接均按选定商店查询，地区之间不共用图标', async (t) => {
  const db = openStore(':memory:')
  const app = await api(db)
  t.after(async () => {
    await app.close()
    db.close()
  })
  const headers = await setupAccount(app)
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    const region = url.searchParams.get('country')
    const id = url.searchParams.get('id')
    calls.push([url.pathname, region, id || url.searchParams.get('term')].join(' '))
    return Response.json({
      results: [
        {
          trackId: Number(id ?? '87654321'),
          trackName: 'Reader ' + region,
          artistName: 'Example',
          trackViewUrl: 'https://apps.apple.com/' + region + '/app/id87654321',
          artworkUrl100: 'https://is1-ssl.mzstatic.com/image/' + region + '.png',
        },
      ],
    })
  })
  async function search(region: string, q: string) {
    const response = await app.inject({ url: '/api/icons/apps', query: { region, q }, headers })
    assert.equal(response.statusCode, 200)
    return response.json().map((row: { id: string }) => row.id)
  }
  const link = 'https://apps.apple.com/us/app/example/id87654321?l=en'
  assert.deepEqual(await search('cn', link), ['ios:cn:87654321'])
  assert.deepEqual(await search('us', '87654321'), ['ios:us:87654321'])
  assert.deepEqual(await search('jp', 'Reader'), ['ios:jp:87654321'])
  assert.deepEqual(await search('cn', 'Reader'), ['ios:cn:87654321'])
  assert.deepEqual(await search('cn', '87654321'), ['ios:cn:87654321'])
  assert.deepEqual(calls, [
    '/lookup cn 87654321',
    '/lookup us 87654321',
    '/search jp Reader',
    '/search cn Reader',
  ])
})
