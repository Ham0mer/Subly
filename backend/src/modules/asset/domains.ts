import { domainToASCII } from 'node:url'
import { parse } from 'tldts'
import { z } from 'zod'
import { parseWhois, queryWhois, whoisServer } from './whois.ts'
import { local } from '../../domain/model.ts'
import type { DomainLookup, DomainQuote } from '../../domain/quotes.ts'

const numberOrMissing = z
  .union([z.number().nonnegative().max(1e9), z.literal('n/a'), z.null()])
  .optional()
const quoteRow = z.object({
  registrar: z.string().min(1).max(100),
  registrarname: z.string().min(1).max(150),
  currency: z.string().regex(/^[a-z]{3}$/i),
  register: numberOrMissing,
  register_cny: numberOrMissing,
  renew: numberOrMissing,
  renew_cny: numberOrMissing,
  updatedtime: z.string().max(32),
})
const priceResponse = z.object({
  code: z.literal(100),
  data: z.object({ domain: z.string(), total: z.int().nonnegative(), price: z.array(z.unknown()) }),
})
export function parseQuotes(body: unknown, suffix: string): DomainQuote[] {
  const { data } = priceResponse.parse(body)
  if (domainToASCII(data.domain) !== suffix || data.price.length !== data.total)
    throw new Error('报价列表不完整')
  const amount = (value: unknown) => (typeof value === 'number' ? value : null)
  const results: DomainQuote[] = []
  for (const raw of data.price) {
    const parsed = quoteRow.safeParse(raw)
    if (!parsed.success) continue
    const row = parsed.data
    results.push({
      suffix,
      code: row.registrar,
      registrar: row.registrarname,
      currency: row.currency.toUpperCase(),
      register: amount(row.register),
      registerCny: amount(row.register_cny),
      renew: amount(row.renew),
      renewCny: amount(row.renew_cny),
      updatedAt: row.updatedtime,
    })
  }
  if (data.total && !results.length) throw new Error('报价格式异常')
  return results.sort((a, b) => a.registrar.localeCompare(b.registrar, 'zh-CN'))
}

export function domainSuffix(host: string) {
  const parsed = parse(host, { allowPrivateDomains: false })
  return parsed.isIcann && parsed.domain === host ? parsed.publicSuffix || undefined : undefined
}
const eventSchema = z.object({ eventAction: z.string(), eventDate: z.iso.datetime({ offset: true }) })
const rdap = z.object({
  ldhName: z.string().optional(),
  events: z.array(z.unknown()).default([]),
  entities: z.array(z.unknown()).default([]),
})
const entity = z.object({
  roles: z.array(z.string()),
  vcardArray: z.tuple([z.literal('vcard'), z.array(z.unknown())]),
})
export function parseDomain(body: unknown, host?: string) {
  const { events, entities, ldhName } = rdap.parse(body)
  if (host && ldhName && domainToASCII(ldhName.replace(/\.$/, '')) !== host)
    throw new Error('RDAP 域名不匹配')
  function date(action: string) {
    for (const raw of events) {
      const row = eventSchema.safeParse(raw).data
      if (row?.eventAction !== action) continue
      const value = new Date(row.eventDate)
      if (Number.isFinite(value.getTime())) return value
    }
  }
  const expiry = date('expiration') || date('registrar expiration')
  const registered = date('registration')
  let registrar: string | undefined
  for (const raw of entities) {
    const entry = entity.safeParse(raw)
    if (!entry.success || !entry.data.roles.includes('registrar')) continue
    for (const field of entry.data.vcardArray[1]) {
      if (Array.isArray(field) && field[0] === 'fn' && typeof field[3] === 'string') {
        registrar = field[3].trim().slice(0, 150)
        break
      }
    }
    if (registrar) break
  }
  if (!expiry && !registered && !registrar) throw new Error('无注册信息')
  return { expiry, registered, registrar, issuer: 'RDAP' as const }
}

async function readText(url: URL, request: typeof fetch, accept: string) {
  const response = await request(url, {
    signal: AbortSignal.timeout(5000),
    redirect: 'error',
    headers: { accept },
  })
  if (!response.ok || !response.body) throw new Error('查询失败')
  let bytes = 0
  const chunks = []
  for await (const chunk of response.body) {
    bytes += chunk.length
    if (bytes > 2000000) throw new Error('响应过大')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString()
}
async function json(url: URL, request: typeof fetch) {
  return JSON.parse(await readText(url, request, 'application/rdap+json, application/json')) as unknown
}
function cache<T>(ttl: number, limit: number) {
  const values = new Map<string, { expires: number; result: T }>()
  const pending = new Map<string, Promise<T>>()
  return async (key: string, load: () => Promise<T>, force = false) => {
    const active = pending.get(key)
    if (active) return active
    const hit = values.get(key)
    if (!force && hit && hit.expires > Date.now()) return hit.result
    const work = load()
      .then((result) => {
        values.set(key, { expires: Date.now() + ttl, result })
        if (values.size > limit) values.delete(values.keys().next().value!)
        return result
      })
      .finally(() => pending.delete(key))
    pending.set(key, work)
    return work
  }
}
const serviceList = z.object({ services: z.array(z.tuple([z.array(z.string()), z.array(z.string())])) })
type Registration = Omit<ReturnType<typeof parseWhois>, 'issuer'> & {
  issuer: NonNullable<DomainLookup['issuer']>
}
export function domainService(request: typeof fetch = fetch, whois: typeof queryWhois = queryWhois) {
  const directory = cache<z.infer<typeof serviceList>>(86400000, 1)
  const records = cache<Registration>(300000, 256)
  const servers = cache<string>(86400000, 256)
  const prices = cache<DomainQuote[]>(300000, 128)
  async function fromRdap(host: string) {
    const url = new URL('https://data.iana.org/rdap/dns.json')
    const list = await directory(url.href, async () => serviceList.parse(await json(url, request)))
    const base = list.services
      .find(([tlds]) => tlds.includes(host.split('.').at(-1)!))?.[1]
      .find((u) => u.startsWith('https://'))
    if (!base) throw new Error('后缀暂无 RDAP')
    const response = await json(new URL('domain/' + host, base.replace(/\/?$/, '/')), request)
    return parseDomain(response, host)
  }
  async function fromWhois(host: string) {
    const tld = host.split('.').at(-1)!
    const server = await servers(tld, () =>
      whoisServer(tld, (url) => readText(url, request, 'text/html')),
    )
    return parseWhois(await whois(server, host), host)
  }
  async function registration(host: string, force: boolean) {
    return records(
      host,
      async () => {
        const primary = await fromRdap(host).catch(() => undefined)
        if (!primary) return fromWhois(host)
        if (primary.registered && primary.expiry && primary.registrar) return primary
        const extra = await fromWhois(host).catch(() => undefined)
        if (!extra) return primary
        const addsData =
          (!primary.registered && extra.registered) ||
          (!primary.expiry && extra.expiry) ||
          (!primary.registrar && extra.registrar)
        if (!addsData) return primary
        return {
          registered: primary.registered ?? extra.registered,
          expiry: primary.expiry ?? extra.expiry,
          registrar: primary.registrar || extra.registrar,
          issuer: 'RDAP + WHOIS',
        }
      },
      force,
    )
  }
  function quotes(suffix: string, force: boolean) {
    const url = new URL('https://www.nazhumi.com/api/v1')
    url.search = new URLSearchParams({ domain: suffix, order: 'renew' }).toString()
    return prices(url.href, async () => parseQuotes(await json(url, request), suffix), force)
  }
  return async function lookup(host: string, zone: string, force = false): Promise<DomainLookup> {
    const suffix = domainSuffix(host)
    if (!suffix)
      return { host, quotes: [], error: '请输入可注册的主域名，例如 example.com，去掉子域名和路径' }
    const [record, offers] = await Promise.allSettled([registration(host, force), quotes(suffix, force)])
    const result: DomainLookup = { host, suffix, quotes: [] }
    if (record.status === 'fulfilled') {
      const { registered, expiry, registrar, issuer } = record.value
      result.issuer = issuer
      if (registered)
        result.registered = typeof registered === 'string' ? registered : local(registered, zone).date
      if (expiry) result.detected = typeof expiry === 'string' ? expiry : local(expiry, zone).date
      if (registrar) result.registrar = registrar
    }
    if (!result.detected)
      result.error =
        record.status === 'rejected' && record.reason instanceof RangeError
          ? 'WHOIS 服务器解析到非公网地址，请检查 DNS 或代理设置'
          : '未查到注册到期日，请核对域名或手动填写'
    if (offers.status === 'fulfilled') result.quotes = offers.value
    else result.quoteError = '哪煮米报价暂时不可用'
    return result
  }
}
export type DomainService = ReturnType<typeof domainService>
export const lookupDomain = domainService()
