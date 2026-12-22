export type DomainQuote = {
  suffix: string
  code: string
  registrar: string
  currency: string
  register: number | null
  registerCny: number | null
  renew: number | null
  renewCny: number | null
  updatedAt: string
}

export type DomainLookup = {
  host: string
  suffix?: string
  registered?: string
  registrar?: string
  detected?: string
  issuer?: 'RDAP' | 'WHOIS' | 'RDAP + WHOIS'
  error?: string
  quotes: DomainQuote[]
  quoteError?: string
}

// Only match aliases when the provider actually appears in the suffix's current price list.
const aliases: Record<string, string> = {
  阿里云计算有限公司: 'aliyun',
  阿里云计算北京有限公司: 'aliyun',
  北京新网数码信息技术有限公司: 'xinnet',
  广州云讯信息科技有限公司: 'tencent',
  烟台帝思普网络科技有限公司: 'tencent',
  成都西维数码科技有限公司: 'west',
  华为云计算技术有限公司: 'huawei',
  厦门易名科技股份有限公司: 'ename',
  杭州爱名网络有限公司: '22cn',
  万网: 'aliyun',
  阿里云万网: 'aliyun',
  alibabacloudcomputingbeijing: 'aliyun',
  腾讯云dnspod: 'tencent',
  dnspod: 'tencent',
  dnspodinc: 'tencent',
  tencentcloud: 'tencent',
  huaweicloud: 'huawei',
  cloudflareregistrar: 'cloudflare',
  cf: 'cloudflare',
  狗爹: 'godaddy',
  godaddycom: 'godaddy',
  猪肉包: 'porkbun',
  chengduwestdimensiondigitaltechnology: 'west',
}
function key(name: string) {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/(?:[,\s]+(?:co\.?[,\s]+ltd|inc|llc|ltd|limited|corporation|corp|gmbh)\.?)$/i, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
}
export function matchQuote(quotes: DomainQuote[], provider?: string) {
  if (!provider) return
  const normalized = key(provider)
  if (!normalized) return
  const target = Object.hasOwn(aliases, normalized) ? aliases[normalized] : normalized
  const matches = quotes.filter((q) => key(q.code) === target || key(q.registrar) === normalized)
  if (matches.length === 1) return matches[0]
}
