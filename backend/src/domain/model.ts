import { currencies, currencyDigits } from './currencies.ts'
import { z } from 'zod'
import Decimal from 'decimal.js'
import { addDays, addMonths, days, monthsBetween } from './dates.ts'
import type { DomainQuote } from './quotes.ts'

export { addDays, addMonths, days } from './dates.ts'

export const kinds = { subscription: '订阅', domain: '域名', cert: 'SSL 证书', server: '服务器' }
export const modes = { auto: '自动续费', manual: '手动续费', none: '仅监测到期' }
export { currencies, mainCurrencies, currencyDigits } from './currencies.ts'
const short = z.string().trim().max(150)
export const day = z.iso.date().refine((s) => s >= '1900-01-01' && s <= '9999-12-31')
export const price = z
  .number()
  .min(0)
  .max(1e9)
  .refine((v) => new Decimal(v).dp() <= 4)
export function validAmount(value: number, currency: string) {
  return Number.isFinite(value) && new Decimal(value).dp() <= currencyDigits(currency)
}
const offsets = z.array(z.int().min(0).max(365)).max(20)
const interval = z.int().min(1).max(365)
const link = z.union([z.literal(''), z.url({ protocol: /^https?$/ }).max(1500)])
export const itemSchema = z
  .object({
    name: short.min(1),
    kind: z.enum(['subscription', 'domain', 'cert', 'server']),
    category: short.min(1),
    logo: short,
    url: link,
    tags: short,
    amount: price,
    currency: z.enum(currencies),
    start: z.union([day, z.literal('')]).optional(),
    due: z.union([day, z.literal('')]),
    every: interval,
    unit: z.enum(['month', 'day', 'once']),
    mode: z.enum(['auto', 'manual', 'none']),
    status: z.enum(['active', 'paused', 'cancelled']),
    trial: z.boolean(),
    method: short,
    notes: z.string().max(3000),
    host: z.string().trim().max(253),
    provider: short,
    region: short,
    spec: short,
    ip: short,
    expiry: z.union([day, z.literal('')]),
    locked: z.boolean(),
    offsets: offsets.nullable(),
  })
  .refine((v) => validAmount(v.amount, v.currency), {
    path: ['amount'],
    message: 'Check the decimal places for this currency.',
  })
  .refine(
    (v) => (v.mode === 'none' ? v.kind !== 'subscription' && !!(v.expiry || v.host) : !!v.due),
    '请填写扣费日期或有效期',
  )
  .refine((v) => !v.start || v.start < v.due, {
    path: ['due'],
    message: '下次续费日须晚于起始日期',
  })
  .refine((v) => !v.start || recurringSubscription(v), {
    path: ['start'],
    message: '仅非试用的周期订阅支持起始日期',
  })
  .refine(
    (v) => !['cert', 'domain'].includes(v.kind) || !!v.host || !!v.expiry,
    '请填写检测域名或到期日',
  )
export const settingsSchema = z.object({
  name: short.min(1),
  timezone: z
    .string()
    .max(80)
    .refine((t) => {
      try {
        new Intl.DateTimeFormat('zh', { timeZone: t })
        return true
      } catch {
        return false
      }
    }),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  subs: offsets,
  assets: offsets,
  email: z.union([z.literal(''), z.email().max(254)]),
  tracked: z
    .array(z.enum(currencies))
    .max(currencies.length)
    .refine((list) => new Set(list).size === list.length && !list.includes('CNY'))
    .optional(),
  rates: z
    .partialRecord(z.enum(currencies), z.number().positive().max(100000))
    .refine((v) => v.CNY === 1),
})
export type Settings = z.infer<typeof settingsSchema>
export const defaults: Settings = {
  name: '老李',
  timezone: 'Asia/Shanghai',
  time: '09:00',
  subs: [3, 1],
  assets: [30, 7, 1],
  email: '',
  rates: { CNY: 1 },
}
export type Input = z.infer<typeof itemSchema>
const initialMode: Record<Input['kind'], Input['mode']> = {
  subscription: 'auto',
  cert: 'none',
  server: 'manual',
  domain: 'manual',
}
export const blank = (kind: Input['kind'], today: string): Input => ({
  name: '',
  kind,
  category: kind === 'subscription' ? '其他' : kinds[kind],
  logo: '',
  url: '',
  tags: '',
  amount: 0,
  currency: 'CNY',
  due: today,
  every: kind === 'domain' ? 12 : 1,
  unit: 'month',
  mode: initialMode[kind],
  status: 'active',
  trial: false,
  method: '',
  notes: '',
  host: '',
  provider: '',
  region: '',
  spec: '',
  ip: '',
  expiry: '',
  locked: false,
  offsets: null,
})
export type Item = Input & {
  id: string
  checked?: string
  detected?: string
  registered?: string
  registrar?: string
  domainQuote?: DomainQuote
  quoteError?: string
  issuer?: string
  error?: string
}
export type Payment = {
  id: string
  itemId: string
  name: string
  category: string
  due: string
  paid: string
  currency: Input['currency']
  amount: number
  rate: number
  automatic?: boolean
  backfilled?: boolean
  cny: number
}
export type PushChannel = 'bark' | 'telegram' | 'scmax'
export type Delivery = {
  status: 'pending' | 'sent' | 'off' | 'failed'
  attempts: number
  nextTry: number
}
export type Notice = {
  push?: Partial<Record<PushChannel, Delivery>>
  key: string
  title: string
  message: string
  created: string
  read: boolean
  mail: 'pending' | 'sent' | 'off' | 'failed'
  attempts: number
  nextTry: number
}
export type RateSnapshot = {
  rates: Settings['rates']
  retained?: string[]
  checkedAt?: number
  syncedAt?: number
  observedAt?: string
  delayedMinutes?: number
  error?: string
  retryAt?: number
}
export type ExchangeStatus = RateSnapshot & {
  configured: boolean
  refreshing: boolean
  invalidKey: boolean
}
export function rateFor(settings: Settings, currency: Input['currency'], fx?: RateSnapshot) {
  return currency === 'CNY' ? 1 : (settings.rates[currency] ?? fx?.rates[currency])
}
export type State = {
  fx?: ExchangeStatus
  items: Item[]
  payments: Payment[]
  settings: Settings
  notices: Notice[]
  smtp: boolean
}
export type Event = { item: Item; date: string; kind: 'expiry' | 'bill' | 'trial' }
export function local(now: Date, zone: string) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]))
  return { date: map.year + '-' + map.month + '-' + map.day, time: map.hour + ':' + map.minute }
}
export function occurrence(item: Input, n: number) {
  if (n === 0) return item.due
  if (item.unit === 'day') return addDays(item.due, n * item.every)
  // A short first renewal month must not permanently shift a 29th–31st start.
  if (item.start && item.start.slice(-2) !== item.due.slice(-2)) {
    const offset = monthsBetween(item.due, item.start)
    if (offset % item.every === 0 && addMonths(item.start, offset) === item.due)
      return addMonths(item.start, offset + n * item.every)
  }
  return addMonths(item.due, n * item.every)
}
export function indexAt(item: Input, date: string) {
  if (item.unit === 'once' || date <= item.due) return 0
  const count = item.unit === 'day' ? days(date, item.due) : monthsBetween(date, item.due)
  return Math.max(0, Math.floor(count / item.every))
}
export function recurringSubscription(item: { kind: string; unit: string; trial: boolean }) {
  return item.kind === 'subscription' && item.unit !== 'once' && !item.trial
}
// indexAt counts month boundaries, so check whether the last anniversary has arrived.
function periodsBefore(first: Input, end: string) {
  const index = indexAt(first, end)
  return index + Number(occurrence(first, index) < end)
}
// Only suggest a date on entry. An unpaid manual renewal must stay due as time passes.
export function renewalFromStart(item: Input, today: string) {
  if (!item.start || !recurringSubscription(item) || !interval.safeParse(item.every).success)
    return item.due
  const first = { ...item, due: item.start, start: undefined }
  const date = occurrence(first, Math.max(1, periodsBefore(first, today)))
  return date.startsWith('+') ? '' : date
}
export function backfillPlan(item: Input, today: string, history: Payment[]) {
  if (
    !item.start ||
    !recurringSubscription(item) ||
    !interval.safeParse(item.every).success ||
    item.status !== 'active' ||
    !price.safeParse(item.amount).success ||
    !item.amount
  )
    return
  const first = { ...item, due: item.start, start: undefined }
  const end = item.due <= today ? item.due : addDays(today, 1)
  const periods = periodsBefore(first, end)
  if (!periods) return
  const recorded = new Set<number>()
  for (const { due } of history) {
    if (due < item.start || due >= end) continue
    const index = indexAt(first, due)
    if (occurrence(first, index) === due) recorded.add(index)
  }
  // The form only needs a count, even for daily subscriptions spanning many years.
  return {
    count: periods - recorded.size,
    *dates() {
      for (let n = 0; n < periods; n++) {
        if (!recorded.has(n)) yield occurrence(first, n)
      }
    },
  }
}
export function expiry(i: Item) {
  return (i.locked ? i.expiry : i.detected) || i.expiry || i.detected || ''
}
export function nextDue(item: Item, payments: Payment[], today: string) {
  if (item.mode === 'none' || !item.due) return ''
  const recorded = new Set(payments.filter((p) => p.itemId === item.id).map((p) => p.due))
  let index = item.mode === 'auto' ? indexAt(item, today) : 0
  let due = occurrence(item, index)
  while (recorded.has(due) || (due < today && item.mode === 'auto' && item.unit !== 'once')) {
    if (item.unit === 'once') return ''
    due = occurrence(item, ++index)
  }
  return due
}
export function events(items: Item[], payments: Payment[], start: string, end: string, overdue = false) {
  const out: Event[] = []
  for (const item of items) {
    if (item.status !== 'active') continue
    const exp = expiry(item)
    if (exp && exp <= end && (exp >= start || overdue)) out.push({ item, date: exp, kind: 'expiry' })
    if (!item.due || item.mode === 'none') continue
    const recorded = new Set(payments.filter((p) => p.itemId === item.id).map((p) => p.due))
    let index = item.mode === 'auto' ? indexAt(item, start) : 0
    for (; ; index++) {
      const date = occurrence(item, index)
      if (date > end || date.startsWith('+')) break
      if (!recorded.has(date)) {
        if (date >= start || (overdue && (item.mode !== 'auto' || item.unit === 'once')))
          out.push({ item, date, kind: item.trial && index === 0 ? 'trial' : 'bill' })
        if (item.mode !== 'auto') break
      }
      if (item.unit === 'once') break
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.item.name.localeCompare(b.item.name))
}
export function eventLabel(e: Event) {
  if (e.kind === 'expiry') return '有效期截止'
  if (e.kind === 'trial') return '试用结束'
  return modes[e.item.mode]
}
export function convert(amount: number, rate: number) {
  return new Decimal(amount).times(rate).toDecimalPlaces(2).toNumber()
}
export function monthly(item: Item, settings: Settings, fx?: RateSnapshot) {
  if (item.mode === 'none' || item.status !== 'active' || item.unit === 'once') return 0
  return (
    (convert(item.amount, rateFor(settings, item.currency, fx) || 0) / item.every) *
    (item.unit === 'day' ? 365.25 / 12 : 1)
  )
}
export function report(data: State, year: string) {
  const rows = events(data.items, data.payments, year + '-01-01', year + '-12-31')
    .filter((e) => e.kind !== 'expiry')
    .map(({ date, item }) => ({
      date,
      category: item.category,
      value: convert(item.amount, rateFor(data.settings, item.currency, data.fx) || 0),
      paid: false,
    }))
  for (const p of data.payments) {
    if (p.paid.startsWith(year))
      rows.push({ date: p.paid, category: p.category, value: p.cny, paid: true })
  }
  return rows
}
export function money(value: number, currency = 'CNY') {
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: currencyDigits(currency),
  }).format(value)
}
