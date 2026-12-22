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
export const sources = { logos: 'SVG Logos', si: 'Simple Icons', lobe: 'LobeHub', ios: 'App Store' }
export const storeId = /^ios:(cn|us|hk|tw|jp|sg|gb):([1-9]\d{4,11})$/
export function storeLink(id: string) {
  const match = storeId.exec(id)
  return match ? 'https://apps.apple.com/' + match[1] + '/app/id' + match[2] : ''
}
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
    const code = parsed.pathname.split('/')[1].toLowerCase()
    return { id: match[1], region: Object.hasOwn(stores, code) ? code : region }
  }
  if (!term || term.length > 60 || /[@/\\:]/.test(term) || [...term].some((c) => c.charCodeAt(0) < 32))
    return null
  return { term, region }
}
const normalize = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
const aliases: Record<string, string[]> = {
  'logos:openai-icon': [
    'ChatGPT',
    'Chat GPT',
    'OpenAI',
    'chatgpt.com',
    'openai.com',
    'GPT Plus',
    'ChatGPT Team',
    'OpenAI API',
    'ChatGPT API',
  ],
  'logos:google-gemini-icon': ['Gemini', 'Google AI', '谷歌 Gemini', 'gemini.google.com'],
  'logos:google-cloud': ['GCP', '谷歌云', '谷歌云平台', 'cloud.google.com'],
  'logos:google-drive': ['谷歌云端硬盘', 'drive.google.com'],
  'logos:google-one': ['Google One', '谷歌会员', 'one.google.com'],
  'logos:youtube-icon': ['油管', 'YouTube', 'youtu.be', 'youtube.com'],
  'si:youtubemusic': ['油管音乐', 'music.youtube.com'],
  'logos:netflix-icon': ['奈飞', '网飞', 'Netflix', 'netflix.com'],
  'logos:github-icon': ['GitHub', 'github.com'],
  'logos:github-copilot': ['Copilot', 'GitHub Copilot'],
  'logos:spotify-icon': ['Spotify', 'spotify.com'],
  'si:icloud': ['iCloud+', '苹果云', 'icloud.com'],
  'si:applemusic': ['苹果音乐', 'music.apple.com'],
  'si:appletv': ['Apple TV+', 'tv.apple.com'],
  'logos:microsoft-icon': [
    'Microsoft 365',
    'Office 365',
    '微软',
    '微软365',
    'microsoft.com',
    'office.com',
  ],
  'logos:microsoft-onedrive': ['OneDrive', 'onedrive.live.com'],
  'logos:adobe-icon': ['Adobe Creative Cloud', 'Adobe CC', '奥多比'],
  'logos:adobe-photoshop': ['Photoshop'],
  'logos:aws': [
    'Amazon Web Services',
    '亚马逊云',
    '亚马逊云科技',
    '亚马逊 AWS',
    'aws.amazon.com',
    'amazonaws.com',
  ],
  'logos:microsoft-azure': ['Microsoft Azure', '微软云', '微软 Azure', 'azure.com'],
  'logos:oracle': ['甲骨文', '甲骨文云', 'Oracle Cloud', 'oracle.com', 'oraclecloud.com'],
  'logos:digital-ocean-icon': ['DigitalOcean', 'digitalocean.com'],
  'logos:linode': ['Linode', 'linode.com'],
  'logos:cloudflare-icon': ['Cloudflare', 'CF', 'cloudflare.com', 'Cloudflare Registrar'],
  'logos:vultr-icon': ['Vultr', 'vultr.com'],
  'si:hetzner': ['Hetzner', 'hetzner.cloud', 'hetzner.com'],
  'si:godaddy': ['狗爹', 'godaddy.com'],
  'si:namesilo': ['NameSilo', 'namesilo.com'],
  'si:namecheap': ['Namecheap', 'namecheap.com'],
  'si:porkbun': ['猪肉包', 'porkbun.com'],
  'si:synology': ['群晖', '群晖云', 'synology.com'],
  'si:nextcloud': ['Nextcloud', 'nextcloud.com'],
  'logos:notion-icon': ['Notion', 'notion.so', 'notion.com'],
  'logos:cursor-icon': ['Cursor', 'cursor.com', 'cursor.sh'],
  'logos:claude-icon': ['Claude', 'claude.ai', '克劳德'],
  'logos:deepseek-icon': ['深度求索', 'DeepSeek', 'deepseek.com'],
  'lobe:tencentcloud': ['腾讯云', '腾讯云轻量', 'cloud.tencent.com', 'tencentcloud.com', 'dnspod.cn'],
  'lobe:alibabacloud': ['阿里云', '阿里云万网', '万网', 'Aliyun', 'aliyun.com', 'alibabacloud.com'],
  'lobe:huaweicloud': ['华为云', 'huaweicloud.com'],
  'lobe:baiducloud': ['百度云', '百度智能云', 'cloud.baidu.com'],
  'lobe:volcengine': ['火山引擎', '火山云', 'volcengine.com'],
  'lobe:statecloud': ['天翼云', 'ctyun.cn'],
  'lobe:qiniu': ['七牛云', 'qiniu.com'],
  'lobe:siliconcloud': ['硅基流动', 'SiliconFlow', 'siliconflow.cn'],
  'lobe:qwen': ['通义千问', '千问', '通义', 'qwen.ai'],
  'lobe:doubao': ['豆包', 'doubao.com'],
  'lobe:kimi': ['月之暗面', 'Kimi', 'kimi.com'],
  'lobe:zhipu': ['智谱', '智谱清言', 'zhipuai.cn'],
  'lobe:openrouter': ['OpenRouter', 'openrouter.ai'],
  'lobe:bilibili': ['B站', '哔哩哔哩', '哔哩哔哩漫画', 'bilibili', 'bilibili.com'],
  'si:neteasecloudmusic': ['网易云', '网易云音乐', '网易音乐', 'music.163.com'],
  'si:sinaweibo': ['微博', '新浪微博', 'weibo.com'],
  'si:wechat': ['微信', 'wechat.com', 'weixin.qq.com'],
  'si:alipay': ['支付宝', 'alipay.com'],
  'si:kuaishou': ['快手', 'kuaishou.com'],
  'si:tiktok': ['抖音', 'douyin.com'],
  'si:baidu': ['百度', 'baidu.com'],
  'si:qq': ['腾讯QQ', 'QQ', 'im.qq.com'],
  'si:telegram': ['电报', 'telegram.org'],
  'ios:cn:414603431': ['QQ音乐', 'QQ Music', 'y.qq.com'],
  'ios:cn:458318329': ['腾讯视频', 'WeTV', 'v.qq.com'],
  'ios:cn:393765873': ['爱奇艺', 'iQIYI', 'iqiyi.com'],
  'ios:cn:1458072671': ['剪映', 'jianying.com'],
  'ios:cn:336141475': ['优酷视频', '优酷', 'youku', 'youku.com'],
  'ios:cn:629774477': ['芒果TV', '芒果', 'mgtv.com'],
  'ios:cn:1160172628': ['夸克', 'quark.cn'],
  'ios:cn:6755949705': ['夸克网盘', 'pan.quark.cn'],
  'ios:cn:547166701': ['百度网盘', 'pan.baidu.com'],
  'ios:cn:1494661473': ['阿里云盘', 'alipan.com', 'aliyundrive.com'],
  'ios:cn:1484048379': ['腾讯会议', 'meeting.tencent.com'],
  'ios:cn:472208016': ['酷狗音乐', '酷狗', 'kugou.com'],
  'ios:cn:1401729613': ['飞书', 'feishu.cn'],
  'ios:cn:952059546': ['微信读书', 'weread.qq.com'],
  'ios:cn:876336838': ['喜马拉雅', 'ximalaya.com'],
  'ios:cn:599852710': ['WPS Office', 'WPS', 'wps.cn'],
  'ios:cn:1503466530': ['迅雷', '迅雷网盘', 'xunlei.com'],
  'ios:cn:1446829613': ['115生活', '115网盘', '115.com'],
}
const planSuffix =
  /(?:plus|premium|pro|max|ultra|team|family|personal|business|订阅|黑胶|豪华|至尊|连续|\bECS|\bCVM|白金|黄金|会员|大会员|超级会员|年费|包月|包年|高级版|专业版|家庭版|年度|月付|季付|年付|svip|vip|vps|服务器|云主机|域名|续费|轻量应用服务器|\d+\s*(?:tb|gb))$/i
export function appName(value: string) {
  const name = value.trim()
  // Keep names such as 1Password and Proton intact.
  let key = name
  for (let i = 0; i < 4; i++) key = key.replace(planSuffix, '').trim()
  return key || name
}
export function exactApp(term: string, apps: StoreResult[]) {
  const normalized = normalize(appName(term))
  const matches = apps.filter((a) => normalize(a.name.split(/\s*[-–—:：｜|·(（]/)[0]) === normalized)
  return matches.length === 1 ? matches[0] : undefined
}

export function createCatalog(labels: BrandList) {
  const names = new Map<string, string>()
  const domains = new Map<string, string>()
  const entries = Object.entries(labels).map(([id, title]) => {
    const slug = id.split(':')[1]
    const keywords = [title, slug, ...(aliases[id] || [])].map(normalize)
    for (const key of keywords.slice(0, 2)) {
      if (!names.has(key) || id.endsWith('-icon')) names.set(key, id)
    }
    return { id, title, keywords }
  })
  for (const [id, words] of Object.entries(aliases)) {
    if (!labels[id] && !storeId.test(id)) continue
    for (const word of words) {
      if (word.includes('.')) domains.set(word, id)
      else names.set(normalize(word), id)
    }
  }
  const byDomain = (value: string) => {
    const url = parseUrl(value.includes('://') ? value : 'https://' + value)
    if (!url || !['https:', 'http:'].includes(url.protocol)) return ''
    let host = url.hostname
    while (host.includes('.')) {
      const id = domains.get(host)
      if (id) return id
      const first = host.split('.')[0]
      if (host.split('.').length === 2 && first.length >= 3) return names.get(normalize(first)) || ''
      host = host.slice(first.length + 1)
    }
    return ''
  }
  const byName = (value = '') => {
    const raw = value.trim()
    if (!raw) return ''
    if (raw.includes('.') && !/\s/.test(raw)) return byDomain(raw) || names.get(normalize(raw)) || ''
    const short = appName(raw)
    return names.get(normalize(raw)) || names.get(normalize(short)) || ''
  }
  function auto(item: { name?: string; provider?: string; url?: string; kind: string }) {
    if (item.kind === 'subscription' && item.url) {
      const app = storeQuery(item.url, 'cn')
      if (app?.id) return 'ios:' + app.region + ':' + app.id
    }
    const fromName = item.kind === 'subscription' || !item.name?.includes('.') ? byName(item.name) : ''
    return byName(item.provider) || fromName || (item.url ? byDomain(item.url) : '')
  }
  function resolve(item: {
    name?: string
    provider?: string
    url?: string
    kind: string
    logo: string
  }) {
    if (item.logo === 'none') return ''
    if (item.logo)
      return Object.hasOwn(labels, item.logo) || storeId.test(item.logo) ? item.logo : byName(item.logo)
    return auto(item)
  }
  function search(term: string) {
    const key = normalize(term)
    const first = byName(term)
    const ranked = entries
      .map(({ id, title, keywords }) => {
        let score = 4
        if (id === first) score = 0
        else if (keywords.includes(key)) score = 1
        else if (keywords.some((k) => k.startsWith(key))) score = 2
        else if (keywords.some((k) => k.includes(key))) score = 3
        return { id, title, score }
      })
      .filter((e) => e.score < 4)
    return ranked
      .sort(
        (a, b) => a.score - b.score || a.title.length - b.title.length || a.title.localeCompare(b.title),
      )
      .slice(0, 36)
  }
  function title(id: string) {
    return Object.hasOwn(labels, id) ? labels[id] : aliases[id]?.[0] || ''
  }
  return { labels, resolve, auto, search, title, ready: entries.length > 0 }
}
export type Catalog = ReturnType<typeof createCatalog>
