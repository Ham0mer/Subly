import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blank, expiry, type Item } from '../src/domain/model.ts'
import { matchQuote } from '../src/domain/quotes.ts'
import { detect, normalize } from '../src/modules/asset/detect.ts'
import { domainService, domainSuffix, parseDomain, parseQuotes } from '../src/modules/asset/domains.ts'
import { parseWhois, whoisServer } from '../src/modules/asset/whois.ts'
import { openStore } from '../src/database/store.ts'

const zone = 'Asia/Shanghai'
const base = {
  registrar: 'cloudflare',
  registrarname: 'Cloudflare',
  currency: 'usd',
  register: 9.25,
  register_cny: 64.75,
  renew: 10,
  renew_cny: 70,
  renew_eff_cny: 50,
  updatedtime: '2026-01-15 09:00:00',
}
function offers(domain = 'com') {
  const price = [
    base,
    {
      ...base,
      registrar: 'aliyun',
      registrarname: '阿里云',
      currency: 'cny',
      register: 0,
      register_cny: 0,
      renew: 'n/a',
      renew_cny: 'n/a',
    },
  ]
  return { code: 100, data: { domain, price, total: price.length } }
}
const rdap = {
  events: [
    { eventAction: 'last changed' },
    { eventAction: 'registration', eventDate: '2024-04-21T18:30:00Z' },
    { eventAction: 'expiration', eventDate: '2027-04-21T18:30:00Z' },
  ],
  entities: [
    { roles: ['registrant'], vcardArray: ['vcard', [['fn', {}, 'text', '私人信息']]] },
    { roles: ['registrar'], vcardArray: ['vcard', [['fn', {}, 'text', 'Cloudflare, Inc.']]] },
  ],
}
const directory = { services: [[['com'], ['https://rdap.test/base/']]] }

test('按 ICANN 多级后缀、中文域名和小众后缀查询，不把子域名当成可注册域名', () => {
  assert.equal(domainSuffix('example.com.cn'), 'com.cn')
  assert.equal(domainSuffix('example.co.uk'), 'co.uk')
  assert.equal(domainSuffix('example.moe'), 'moe')
  assert.equal(domainSuffix(normalize('例子.中国')), 'xn--fiqs8s')
  for (const name of ['com.cn', 'www.example.com', 'example.invalid', 'example.local'])
    assert.equal(domainSuffix(name), undefined)
  assert.throws(() => normalize('example.cn\r\nsecond.cn'))
})

test('哪煮米按注册商匹配标准报价，保留零元、原币和缺失值，拒绝错后缀和残缺响应', () => {
  const rows = parseQuotes(offers(), 'com')
  const quote = matchQuote(rows, 'Cloudflare, Inc.')
  assert.equal(quote?.currency, 'USD')
  assert.equal(quote?.register, 9.25)
  assert.equal(quote?.registerCny, 64.75)
  assert.equal(quote?.renewCny, 70)
  const ali = matchQuote(rows, 'Alibaba Cloud Computing (Beijing) Co., Ltd.')
  assert.equal(ali?.code, 'aliyun')
  assert.equal(ali?.register, 0)
  assert.equal(ali?.renew, null)
  assert.equal(ali?.renewCny, null)
  assert.equal(matchQuote(rows, '其他注册商'), undefined)
  assert.equal(matchQuote(rows, 'Cloud'), undefined)
  assert.equal(matchQuote([...rows, ...rows], '万网'), undefined)
  assert.throws(() => parseQuotes(offers(), 'net'))
  assert.throws(() => parseQuotes({ code: 201 }, 'com'))
  assert.throws(() => parseQuotes({ code: 100, data: { ...offers().data, total: 3 } }, 'com'))
  assert.deepEqual(parseQuotes({ code: 100, data: { domain: 'gg', total: 0, price: [] } }, 'gg'), [])
})

test('RDAP 只读域名自己的日期和注册商，按账本时区换日，同后缀查询合并且报价请求只含后缀', async () => {
  const urls: string[] = []
  let fallback = 0
  const lookup = domainService(
    async (input) => {
      const url = String(input)
      urls.push(url)
      if (url.includes('data.iana.org')) return Response.json(directory)
      if (url.includes('nazhumi.com')) return Response.json(offers())
      return Response.json(rdap)
    },
    async () => {
      fallback++
      return ''
    },
  )
  const [a, b] = await Promise.all([lookup('example.com', zone), lookup('other.com', 'UTC')])
  assert.equal(a.issuer, 'RDAP')
  assert.equal(a.registered, '2024-04-22')
  assert.equal(a.detected, '2027-04-22')
  assert.equal(a.registrar, 'Cloudflare, Inc.')
  assert.equal(b.registered, '2024-04-21')
  assert.equal(b.quotes.length, 2)
  assert.ok(!JSON.stringify(a).includes('私人信息'))
  assert.equal((await lookup('example.com', 'UTC')).registered, '2024-04-21')
  assert.deepEqual(
    urls.filter((u) => u.includes('nazhumi')),
    ['https://www.nazhumi.com/api/v1?domain=com&order=renew'],
  )
  assert.equal(urls.length, 4)
  await lookup('example.com', zone, true)
  assert.equal(urls.filter((u) => u === 'https://rdap.test/base/domain/example.com').length, 2)
  assert.equal(urls.filter((u) => u.includes('nazhumi')).length, 2)
  assert.equal(fallback, 0)
  assert.throws(() => parseDomain({ ...rdap, ldhName: 'other.com' }, 'example.com'))
})

test('没有 RDAP 时使用注册局 WHOIS，CNNIC 本地时间按东八区解析，价格服务失败仍返回日期', async () => {
  const queries: string[] = []
  const lookup = domainService(
    async (input) =>
      String(input).includes('iana.org')
        ? Response.json(directory)
        : new Response(null, { status: 502 }),
    async (server, host) => {
      queries.push(server + '/' + host)
      return 'Domain Name: test.com.cn\r\nRegistration Time: 2003-03-10 00:06:34\r\nExpiration Time: 2030-01-01 23:00:00\r\nSponsoring Registrar: 阿里云计算有限公司\r\nRegistrar WHOIS Server: ignore.invalid'
    },
  )
  const info = await lookup('test.com.cn', zone)
  assert.equal(info.issuer, 'WHOIS')
  assert.equal(info.registered, '2003-03-10')
  assert.equal((await lookup('test.com.cn', 'UTC')).registered, '2003-03-09')
  assert.equal(info.detected, '2030-01-01')
  assert.equal(info.error, undefined)
  assert.ok(info.quoteError)
  assert.equal(matchQuote(parseQuotes(offers('com.cn'), 'com.cn'), info.registrar)?.code, 'aliyun')
  assert.deepEqual(queries, ['whois.cnnic.cn/test.com.cn'])
})

test('小众后缀按 IANA 找 WHOIS，保留日期缺失的部分结果，拒绝其他域名及无效日期', async () => {
  const server = await whoisServer('gg', async (url) => {
    assert.equal(url.href, 'https://www.iana.org/whois?q=gg')
    return 'domain: GG\nwhois:  whois.gg\n'
  })
  assert.equal(server, 'whois.gg')
  const record = parseWhois(
    'Domain:\n    example.gg\nRegistrar:\n    NameCheap, Inc (https://example.com)\n    Registered on 2nd March 2020 at 03:00:01.000\n    Registry fee due on 02nd March each year',
    'example.gg',
  )
  assert.equal(record.registered, '2020-03-02')
  assert.equal(record.registrar, 'NameCheap, Inc')
  assert.equal(record.expiry, undefined)
  assert.equal(
    parseWhois('Registered on: 01-Jan-2022\nExpiry date: 28-Feb-2028', 'example.co.uk').expiry,
    '2028-02-28',
  )
  assert.throws(() => parseWhois('Domain Name: wrong.com\nCreation Date: 2023-01-01', 'example.com'))
  assert.throws(() => parseWhois('Creation Date: 2023-02-29', 'example.com'))
})

test('WHOIS 只补 RDAP 缺项，两种注册查询均失败仍能取报价', async () => {
  const lookup = domainService(
    async (input) => {
      const url = String(input)
      if (url.includes('iana.org')) return Response.json(directory)
      if (url.includes('nazhumi')) return Response.json(offers())
      return url.endsWith('example.com')
        ? Response.json({ events: rdap.events.slice(-1) })
        : new Response(null, { status: 404 })
    },
    async (_, host) => {
      if (host === 'unknown.com') throw new RangeError('解析结果含非公网地址')
      return 'Creation Date: 2000-01-01T00:00:00Z\nRegistry Expiry Date: 2040-01-01T00:00:00Z\nRegistrar: Cloudflare'
    },
  )
  const info = await lookup('example.com', zone)
  assert.equal(info.issuer, 'RDAP + WHOIS')
  assert.equal(info.registered, '2000-01-01')
  assert.equal(info.detected, '2027-04-22')
  assert.equal(info.registrar, 'Cloudflare')
  const other = await lookup('unknown.com', zone)
  assert.match(other.error!, /DNS/)
  assert.equal(other.quotes.length, 2)
  assert.equal(other.detected, undefined)
})

test('保存域名日期和匹配的报价，检测和接口故障不改账单、手动锁定或历史数据', async (t) => {
  const db = openStore(':memory:')
  t.after(() => db.close())
  const item: Item = {
    ...blank('domain', '2027-04-01'),
    id: 'domain',
    host: 'example.com',
    name: '站点',
    amount: 55,
    expiry: '2027-05-01',
    locked: true,
  }
  db.save(item)
  const quotes = parseQuotes(offers(), 'com')
  await detect(db, item, false, async (host) => ({
    host,
    registered: '2021-04-01',
    detected: '2027-04-22',
    registrar: 'Cloudflare, Inc.',
    issuer: 'RDAP',
    quotes,
  }))
  const saved = db.item(item.id)!
  assert.equal(saved.registered, '2021-04-01')
  assert.equal(saved.domainQuote?.renew, 10)
  assert.equal(saved.currency, 'CNY')
  assert.equal(saved.amount, 55)
  assert.equal(saved.due, '2027-04-01')
  assert.equal(expiry(saved), item.expiry)
  await detect(db, saved, true, async (host) => ({
    host,
    quotes: [],
    quoteError: '报价失败',
    error: '检测失败',
  }))
  const stale = db.item(item.id)!
  assert.equal(stale.detected, '2027-04-22')
  assert.equal(stale.registered, saved.registered)
  assert.deepEqual(stale.domainQuote, saved.domainQuote)
  assert.ok(stale.quoteError)
  const changed = { ...stale, provider: '万网' }
  db.save(changed)
  await detect(db, changed, true, async (host) => ({ host, registrar: 'Cloudflare', quotes }))
  assert.equal(db.item(item.id)?.domainQuote?.code, 'aliyun')
  await detect(db, changed, true, async (host) => {
    db.save({ ...item, host: 'other.com' })
    return { host, quotes, registered: '2025-01-01' }
  })
  assert.equal(db.item(item.id)?.registered, undefined)
  assert.equal(db.item(item.id)?.domainQuote, undefined)
})
