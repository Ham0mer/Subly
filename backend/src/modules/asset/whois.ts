import { connect } from 'node:net'
import { domainToASCII } from 'node:url'
import { z } from 'zod'
import { normalize, resolvePublic } from './hosts.ts'

// Common registry endpoints remain available if the IANA directory is temporarily unreachable.
const servers = new Map([
  ['cn', 'whois.cnnic.cn'],
  ['xn--fiqs8s', 'whois.cnnic.cn'],
  ['xn--fiqz9s', 'whois.cnnic.cn'],
  ['com', 'whois.verisign-grs.com'],
  ['net', 'whois.verisign-grs.com'],
  ['cc', 'ccwhois.verisign-grs.com'],
  ['hk', 'whois.hkirc.hk'],
  ['tw', 'whois.twnic.net.tw'],
  ['uk', 'whois.nic.uk'],
  ['jp', 'whois.jprs.jp'],
])
export async function whoisServer(tld: string, readDirectory: (url: URL) => Promise<string>) {
  const known = servers.get(tld)
  if (known) return known
  const page = await readDirectory(new URL('https://www.iana.org/whois?q=' + encodeURIComponent(tld)))
  const name = page.match(/^whois:[ \t]+([a-z0-9.-]+)[ \t]*$/im)?.[1]
  if (!name) throw new Error('注册局未提供 WHOIS')
  return normalize(name)
}

// Only query the selected registry. Ignore referral servers and never store the raw response.
export async function queryWhois(server: string, host: string) {
  const address = await resolvePublic(server)
  const query = normalize(host) + (server === 'whois.jprs.jp' ? '/e' : '')
  const socket = connect({ host: address, port: 43, signal: AbortSignal.timeout(4500) })
  try {
    socket.write(query + '\r\n')
    const chunks: Buffer[] = []
    let length = 0
    for await (const chunk of socket) {
      length += chunk.length
      if (length > 256 * 1024) throw new Error('WHOIS 响应过大')
      chunks.push(chunk)
    }
    return Buffer.concat(chunks).toString()
  } finally {
    socket.destroy()
  }
}

const day = z.iso.date()
const instant = z.iso.datetime({ offset: true })
const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
function date(raw: string, offset: string) {
  // A date without a time is already a calendar day. Never shift it across time zones.
  const named = raw.match(/^(\d{1,2})[- ]([a-z]{3})[a-z]*[- ](\d{4})$/i)
  if (named)
    raw = [
      named[3],
      String(1 + months.indexOf(named[2].toLowerCase())).padStart(2, '0'),
      named[1].padStart(2, '0'),
    ].join('-')
  const value = raw.replaceAll('/', '-')
  if (day.safeParse(value).success) return value
  const parts = value.match(
    /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)(?:\s*(Z|[+-]\d{2}:?\d{2}|UTC|GMT))?(?:\s+\(UTC[+-]\d+\))?$/i,
  )
  if (!parts) return
  const zone =
    parts[3]
      ?.toUpperCase()
      .replace(/UTC|GMT/, 'Z')
      .replace(/^([+-]\d{2})(\d{2})$/, '$1:$2') || offset
  if (!zone) return day.safeParse(parts[1]).data
  const iso = parts[1] + 'T' + parts[2] + zone
  if (instant.safeParse(iso).success) return new Date(iso)
}
export function parseWhois(text: string, host: string) {
  const tld = host.split('.').at(-1)!
  const offset = ['cn', 'xn--fiqs8s', 'xn--fiqz9s', 'tw', 'hk'].includes(tld) ? '+08:00' : ''
  const fields = new Map<string, string>()
  const lines = text.split(/\r?\n/)
  for (const [i, line] of lines.entries()) {
    const registration = line
      .trim()
      .match(/^Registered on (\d{1,2})(?:st|nd|rd|th) ([A-Za-z]+) (\d{4})\b/i)
    if (registration && ['gg', 'je'].includes(tld))
      fields.set('registered on', registration.slice(1).join(' '))
    const pair =
      line.trim().match(/^(?:[a-z]\.\s*)?\[([^\]]+)\]\s*(.*)$/i) ||
      line.trim().match(/^([^:：]{1,64})[:：]\s*(.*)$/)
    if (!pair) continue
    const label = pair[1].trim().toLowerCase()
    const next = lines[i + 1]
    const value =
      pair[2].trim() ||
      (['registrar', 'domain', 'domain name'].includes(label) && next && /^\s/.test(next)
        ? next.trim()
        : '')
    if (value && !fields.has(label)) fields.set(label, value)
  }
  const returned = fields.get('domain name') || fields.get('domain')
  if (returned && domainToASCII(returned.toLowerCase().replace(/\.$/, '')) !== host)
    throw new Error('WHOIS 域名不匹配')
  function firstDate(labels: string[]) {
    for (const label of labels) {
      const raw = fields.get(label)
      if (!raw) continue
      const result = date(raw, offset)
      if (result) return result
    }
  }
  const registered = firstDate([
    'registration time',
    'creation date',
    'registration date',
    'registered on',
    'created on',
    'created',
    'registered',
    'domain name commencement date',
    'record created on',
    '登録年月日',
  ])
  const expiry = firstDate([
    'registry expiry date',
    'expiration time',
    'expiry date',
    'expiration date',
    'registrar registration expiration date',
    'expires on',
    'expires',
    'paid-till',
    'record expires on',
    '有効期限',
  ])
  const registrar = (
    fields.get('sponsoring registrar') ||
    fields.get('registrar') ||
    fields.get('registration service provider')
  )
    ?.replace(/\s+(?:\[tag\s|\(https?:\/\/).*$/i, '')
    .trim()
    .slice(0, 150)
  if (!registered && !expiry && !registrar) throw new Error('无 WHOIS 注册信息')
  return { registered, expiry, registrar, issuer: 'WHOIS' as const }
}
