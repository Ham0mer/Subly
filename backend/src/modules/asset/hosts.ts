import { lookup } from 'node:dns/promises'
import { domainToASCII } from 'node:url'
import { isIP } from 'node:net'
import ipaddr from 'ipaddr.js'

export function normalize(value: string) {
  if (!value || /[\s/:@#?%\\]/.test(value)) throw new Error('请仅填写完整域名')
  const host = domainToASCII(value.toLowerCase().replace(/\.$/, ''))
  if (
    isIP(host) ||
    host.length > 253 ||
    !host.includes('.') ||
    !host.split('.').every((p) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(p))
  )
    throw new Error('域名格式不正确')
  return host
}
export function isPublic(address: string) {
  const ip = ipaddr.parse(address)
  return (
    ip.range() === 'unicast' &&
    (ip.kind() === 'ipv4' || (ip as ipaddr.IPv6).match(ipaddr.IPv6.parse('2000::'), 3))
  )
}
export async function resolvePublic(host: string) {
  const addresses = await lookup(host, { all: true })
  if (!addresses.length || !addresses.every((a) => isPublic(a.address)))
    throw new RangeError('解析结果含非公网地址，请检查 DNS 或代理设置')
  const address = addresses.find((a) => a.family === 4) || addresses[0]
  return address.address
}
