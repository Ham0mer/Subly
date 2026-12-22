import { icons } from '@iconify-json/logos'
import * as simpleIcons from 'simple-icons'
import { createRequire } from 'node:module'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { type storeQuery, storeId, type StoreResult, type BrandList } from './query.ts'

// Only installed, trusted SVG assets belong in the catalog. No file name comes from the request.
export const svg = new Map<string, () => string>()
export const labels: BrandList = Object.create(null)
const simpleTitles = new Map<string, string>()
function register(id: string, title: string, render: () => string) {
  labels[id] = title
  svg.set(id, render)
}
for (const icon of Object.values(simpleIcons)) {
  simpleTitles.set(icon.slug, icon.title)
  register(
    'si:' + icon.slug,
    icon.title,
    () =>
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#' +
      (icon.hex === 'FFFFFF' ? '40382e' : icon.hex) +
      '"><path d="' +
      icon.path +
      '"/></svg>',
  )
}
const displayNames: Record<string, string> = {
  tencentcloud: '腾讯云',
  alibabacloud: '阿里云',
  huaweicloud: '华为云',
  baiducloud: '百度智能云',
  volcengine: '火山引擎',
  statecloud: '天翼云',
  qiniu: '七牛云',
  openai: 'OpenAI',
  deepseek: 'DeepSeek',
  openrouter: 'OpenRouter',
}
const format = (slug: string) =>
  displayNames[slug] ||
  simpleTitles.get(slug.replaceAll('-', '')) ||
  slug
    .split('-')
    .map((word) =>
      /^(aws|api|gcp|ai|ibm|cdn)$/.test(word)
        ? word.toUpperCase()
        : word[0].toUpperCase() + word.slice(1),
    )
    .join(' ')
for (const [slug, icon] of Object.entries(icons.icons)) {
  if (icon.hidden) continue
  const viewBox = [
    icon.left || 0,
    icon.top || 0,
    icon.width || icons.width,
    icon.height || icons.height,
  ].join(' ')
  register(
    'logos:' + slug,
    format(slug.replace(/-icon$/, '')),
    () =>
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="' +
      viewBox +
      '">' +
      icon.body +
      '</svg>',
  )
}
const root = join(
  dirname(createRequire(import.meta.url).resolve('@lobehub/icons-static-svg/package.json')),
  'icons',
)
const files = new Set(readdirSync(root))
for (const filename of files) {
  if (!/^[a-z0-9]+\.svg$/.test(filename)) continue
  const slug = filename.slice(0, -4)
  const color = slug + '-color.svg'
  const file = join(root, files.has(color) ? color : filename)
  register('lobe:' + slug, format(slug), () => readFileSync(file, 'utf8'))
}

type App = StoreResult & { art: string }
const queries = new Map<string, { until: number; apps: App[] }>()
const pending = new Map<string, Promise<App[]>>()
const history: number[] = []
const appRow = z.object({
  trackId: z.int().positive(),
  trackName: z.string().min(1),
  trackViewUrl: z.string().optional(),
  artistName: z.string(),
  artworkUrl100: z.string(),
})
export function parseApps(input: unknown, region: string): App[] {
  const parsed = z.object({ results: z.array(z.unknown()) }).parse(input)
  const results: App[] = []
  for (const value of parsed.results) {
    const row = appRow.safeParse(value)
    if (!row.success) continue
    const { trackId, trackName, artistName, artworkUrl100, trackViewUrl } = row.data
    const storefront = trackViewUrl && URL.parse(trackViewUrl)?.pathname.match(/^\/([a-z]{2})\//i)?.[1]
    if (storefront && storefront.toLowerCase() !== region) continue
    const id = 'ios:' + region + ':' + trackId
    const url = URL.parse(artworkUrl100)
    if (
      !storeId.test(id) ||
      !url ||
      url.protocol !== 'https:' ||
      !/^is\d+(-ssl)?\.mzstatic\.com$/.test(url.hostname) ||
      url.port ||
      url.username ||
      url.password ||
      !url.pathname.startsWith('/image/')
    )
      continue
    results.push({ id, name: trackName, developer: artistName, art: url.href })
  }
  return results
}

type Query = NonNullable<ReturnType<typeof storeQuery>>
export async function apple(query: Query): Promise<App[]> {
  const { region, id, term } = query
  const key = region + ':' + (id ? 'id:' + id : 'q:' + term!.toLowerCase())
  const now = Date.now()
  const cached = queries.get(key)
  if (cached && cached.until > now) return cached.apps
  const running = pending.get(key)
  if (running) return running
  while (history.length && history[0] <= now - 60000) history.shift()
  if (history.length >= 18) throw new Error('Apple 请求频繁')
  history.push(now)
  const url = new URL(id ? 'https://itunes.apple.com/lookup' : 'https://itunes.apple.com/search')
  url.search = new URLSearchParams({
    country: region,
    entity: 'software',
    limit: '8',
    ...(id ? { id } : { term: term! }),
  }).toString()
  const task = fetch(url, { signal: AbortSignal.timeout(6500), redirect: 'error' })
    .then(async (response) => {
      if (!response.ok) throw new Error('App Store 暂不可用')
      const apps = parseApps(await response.json(), region).filter(
        (app) => !id || app.id === 'ios:' + region + ':' + id,
      )
      queries.set(key, { apps, until: now + 600000 })
      for (const app of apps)
        queries.set(region + ':id:' + app.id.split(':')[2], { apps: [app], until: now + 24 * 3600000 })
      while (queries.size > 512) queries.delete(queries.keys().next().value!)
      return apps
    })
    .finally(() => pending.delete(key))
  pending.set(key, task)
  return task
}
