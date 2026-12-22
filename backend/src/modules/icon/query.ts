export type BrandList = Record<string, string>
export type StoreResult = { id: string; name: string; developer: string }
export const stores = {
  cn: '中国大陆',
  us: '美国',
  hk: '中国香港',
  tw: '中国台湾',
  jp: '日本',
  sg: '新加坡',
  gb: '英国',
}
export const storeId = /^ios:(cn|us|hk|tw|jp|sg|gb):([1-9]\d{4,11})$/
function parseUrl(value: string) {
  try {
    return new URL(value)
  } catch {
    return null
  }
}
export function storeQuery(raw: string, region: string) {
  const term = raw.trim()
  if (/^[1-9]\d{4,11}$/.test(term)) return { id: term, region }
  if (/^https?:\/\//i.test(term)) {
    const parsed = parseUrl(term)
    const match = parsed?.pathname.match(/\/id([1-9]\d{4,11})\/?$/)
    if (!parsed || !['apps.apple.com', 'itunes.apple.com'].includes(parsed.hostname) || !match)
      return null
    // The request always specifies the storefront, even for a link shared from elsewhere.
    return { id: match[1], region }
  }
  if (!term || term.length > 60 || /[@/\\:]/.test(term) || [...term].some((c) => c.charCodeAt(0) < 32))
    return null
  return { term, region }
}
