import { connect, type TLSSocket } from 'node:tls'
import { normalize, resolvePublic } from './hosts.ts'
export { normalize, isPublic } from './hosts.ts'
import { local, type Item } from '../../domain/model.ts'
import type { Store } from '../../database/store.ts'
import { notice } from '../notification/reminders.ts'
import { lookupDomain, type DomainService } from './domains.ts'
import { matchQuote } from '../../domain/quotes.ts'
export { parseDomain } from './domains.ts'

async function certificate(host: string) {
  const address = await resolvePublic(host)
  return readCertificate(
    connect({ host: address, servername: host, port: 443, rejectUnauthorized: true }),
  )
}
export function readCertificate(socket: TLSSocket) {
  return new Promise<{ expiry: Date; issuer: string }>((resolve, reject) => {
    const timer = setTimeout(() => socket.destroy(new Error('TLS 超时')), 8000)
    socket.once('close', () => clearTimeout(timer))
    socket.once('error', reject)
    socket.once('secureConnect', () => {
      const cert = socket.getPeerCertificate()
      socket.destroy()
      resolve({ expiry: new Date(cert.valid_to), issuer: String(cert.issuer.O || cert.issuer.CN || '') })
    })
  })
}
export const canDetect = (item: Item) => !!item.host && (item.kind === 'cert' || item.kind === 'domain')
export async function detect(
  store: Store,
  item: Item,
  force = false,
  lookup: DomainService = lookupDomain,
) {
  const now = new Date()
  const generation = store.generation
  const zone = store.settings().timezone
  const result: Partial<Item> = { checked: now.toISOString() }
  try {
    const host = normalize(item.host)
    if (item.kind === 'domain') {
      const info = await lookup(host, zone, force)
      if (info.registered) result.registered = info.registered
      if (info.detected) result.detected = info.detected
      if (info.registrar) result.registrar = info.registrar
      if (info.issuer) result.issuer = info.issuer
      result.error = info.error
      result.quoteError = info.quoteError
      const provider = item.provider || info.registrar || item.registrar
      if (!info.quoteError || !item.domainQuote || !matchQuote([item.domainQuote], provider)) {
        result.domainQuote = matchQuote(info.quotes, provider)
      }
    } else {
      const info = await certificate(host)
      result.detected = local(info.expiry, zone).date
      result.issuer = info.issuer
      result.error = undefined
    }
  } catch (error) {
    if (error instanceof RangeError && error.message.includes('非公网')) result.error = error.message
    else if (item.kind === 'cert') result.error = '证书连接或验证失败，请核对公网域名与证书有效性'
    else result.error = '未查到注册到期日，请核对注册域名或手动填写'
  }
  const latest = store.item(item.id)
  if (
    store.generation !== generation ||
    !latest ||
    latest.host !== item.host ||
    latest.kind !== item.kind ||
    (item.kind === 'domain' && latest.provider !== item.provider) ||
    (latest.checked && latest.checked > result.checked!)
  )
    return
  store.save({ ...latest, ...result })
  if (result.error)
    notice(
      store,
      'error:' + item.id + ':' + local(now, zone).date,
      latest.name + ' 检测异常',
      result.error,
      now,
    )
}
