import type { Store } from '../../database/store.ts'
import { Problem } from '../../errors.ts'
import { getItem } from '../subscription/service.ts'
import { z } from 'zod'
import { canDetect, detect, normalize } from './detect.ts'
import { lookupDomain } from './domains.ts'

export const domainQuery = z.object({ host: z.string().trim().min(1).max(253) })

export function lookup(store: Store, query: unknown) {
  const { host } = domainQuery.parse(query)
  let normalized: string
  try {
    normalized = normalize(host)
  } catch {
    throw new Problem('请填写完整的注册域名，不含协议和路径')
  }
  return lookupDomain(normalized, store.settings().timezone)
}
export async function checkAsset(store: Store, id: string) {
  const item = getItem(store, id)
  if (!canDetect(item)) throw new Problem('此项目未配置检测域名')
  await detect(store, item, true)
  store.set('lastRun', '')
  return getItem(store, item.id)
}
