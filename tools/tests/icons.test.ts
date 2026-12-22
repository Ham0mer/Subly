import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCatalog, exactApp, storeLink, storeQuery } from '../../frontend/src/lib/ledger/icons.ts'
import { labels, parseApps } from '../../backend/src/modules/icon/service.ts'
const catalog = createCatalog(labels)
const sub = { kind: 'subscription', logo: '' }

test('品牌、中文别名、套餐、服务商和管理链接自动匹配，手选和默认图标优先', () => {
  for (const name of [
    'ChatGPT Plus',
    'YouTube Premium',
    'Claude Pro',
    'Netflix',
    'Spotify',
    'iCloud+',
    'GitHub Pro',
    'Notion',
    'Gemini',
  ]) {
    const id = catalog.resolve({ ...sub, name })
    assert.ok(labels[id], name)
    assert.equal(catalog.resolve({ ...sub, logo: name }), id)
  }
  assert.equal(catalog.resolve({ ...sub, name: '网易云音乐黑胶VIP' }), 'si:neteasecloudmusic')
  assert.equal(
    catalog.auto({ kind: 'server', provider: '腾讯云 CVM', name: '香港主机' }),
    'lobe:tencentcloud',
  )
  assert.equal(
    catalog.auto({ kind: 'domain', provider: '阿里云', name: 'my-site.cn' }),
    'lobe:alibabacloud',
  )
  assert.equal(catalog.resolve({ ...sub, url: 'https://pan.baidu.com/account' }), 'ios:cn:547166701')
  assert.equal(catalog.resolve({ ...sub, name: 'QQ音乐会员' }), 'ios:cn:414603431')
  assert.equal(catalog.resolve({ ...sub, name: '未知应用 ABC 123' }), '')
  assert.equal(catalog.resolve({ ...sub, name: 'Spotify', logo: 'none' }), '')
  assert.equal(
    catalog.resolve({ ...sub, name: 'Netflix', logo: 'logos:spotify-icon' }),
    'logos:spotify-icon',
  )
  assert.equal(catalog.search('腾讯云')[0].id, 'lobe:tencentcloud')
  assert.equal(catalog.search('OpenAI')[0].id, 'logos:openai-icon')
})

test('商店分享链接、商店地区和图标来源校验，重名不盲选', () => {
  const url = 'https://apps.apple.com/us/app/example/id123456'
  assert.deepEqual(storeQuery(url + '?l=zh', 'cn'), { id: '123456', region: 'us' })
  assert.deepEqual(storeQuery('123456', 'cn'), { id: '123456', region: 'cn' })
  assert.equal(catalog.resolve({ ...sub, url }), 'ios:us:123456')
  assert.equal(storeLink('ios:us:123456'), 'https://apps.apple.com/us/app/id123456')
  assert.equal(storeQuery('https://apps.apple.com.other.net/id123456', 'cn'), null)
  assert.equal(storeQuery('javascript:alert(1)', 'cn'), null)
  const app = { trackId: 123456, trackName: '阅读 - 书城', artistName: 'A' }
  const results = [
    'https://is1-ssl.mzstatic.com/image/a.jpg',
    'http://is1.mzstatic.com/image/b',
    'https://127.0.0.1/image/c',
    'https://is1.mzstatic.com.evil.test/image/d',
  ].map((artworkUrl100) => ({ ...app, artworkUrl100 }))
  const apps = parseApps({ results }, 'cn')
  assert.equal(apps.length, 1)
  assert.equal(exactApp('阅读会员', apps)?.id, 'ios:cn:123456')
  assert.equal(exactApp('阅读', [...apps, { ...apps[0], id: 'ios:cn:654321' }]), undefined)
})

test('Apple 返回其他地区的应用时，不将它标为当前地区', () => {
  const app = {
    trackId: 987654,
    trackName: 'Reader',
    artistName: 'Example',
    artworkUrl100: 'https://is1-ssl.mzstatic.com/image/reader.png',
    trackViewUrl: 'https://apps.apple.com/us/app/reader/id987654?l=zh',
  }
  assert.deepEqual(parseApps({ results: [app] }, 'cn'), [])
  assert.equal(parseApps({ results: [app] }, 'us')[0]?.id, 'ios:us:987654')
})
