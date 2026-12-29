import { currencyDigits } from './currencies.ts'
import Decimal from 'decimal.js'
import { addDays, addMonths, days, monthsBetween } from './dates.ts'
import type { DomainQuote } from './quotes.ts'
import { interval, recurringSubscription, type Input, type Settings } from './schema.ts'

export { addDays, addMonths, days, local } from './dates.ts'
export {
  day,
  price,
  validAmount,
  itemSchema,
  settingsSchema,
  recurringSubscription,
  type Input,
  type Settings,
} from './schema.ts'
export { currencies, mainCurrencies, currencyDigits } from './currencies.ts'

export const kinds = { subscription: '订阅', domain: '域名', cert: 'SSL 证书', server: '服务器' }
export const modes = { auto: '自动续费', manual: '手动续费', none: '仅监测到期' }
export const defaults: Settings = {
  name: '老李',
  timezone: 'Asia/Shanghai',
  time: '09:00',
  subs: [3, 1],
  assets: [30, 7, 1],
  email: '',
  rates: { CNY: 1 },
}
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
export type Payment = Pick<Input, 'name' | 'category' | 'currency' | 'amount' | 'due'> & {
  id: string
  itemId: string
  paid: string
  rate: number
  automatic?: boolean
  backfilled?: boolean
  cny: number
}
export const pushChannels = ['bark', 'telegram', 'scmax'] as const
export type PushChannel = (typeof pushChannels)[number]
export type Delivery = {
  status: 'pending' | 'sent' | 'off' | 'failed'
  attempts: number
  nextTry: number
}
export type Notice = Pick<Delivery, 'attempts' | 'nextTry'> & {
  push?: Partial<Record<PushChannel, Delivery>>
  key: string
  title: string
  message: string
  created: string
  read: boolean
  mail: Delivery['status']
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
// Called only after itemSchema has validated the schedule and amount.
export function* backfillDates(item: Item, today: string, history: Payment[]) {
  if (!item.start || item.status !== 'active' || !item.amount) return
  const first = { ...item, due: item.start, start: undefined }
  const end = item.due <= today ? item.due : addDays(today, 1)
  const periods = periodsBefore(first, end)
  const paid = paidPeriods(history).get(item.id)
  for (let index = 0; index < periods; index++) {
    const date = occurrence(first, index)
    if (!paid?.has(date)) yield date
  }
}
export function expiry(item: Item) {
  if (item.locked && item.expiry) return item.expiry
  return item.detected || item.expiry || ''
}

type PaidPeriods = Map<string, Set<string>>

// Reuse one index for a list, a calendar range or a delivery run.
export function paidPeriods(payments: Payment[] | PaidPeriods): PaidPeriods {
  if (!Array.isArray(payments)) return payments
  const byItem: PaidPeriods = new Map()
  for (const { itemId, due } of payments) {
    const dates = byItem.get(itemId)
    if (dates) dates.add(due)
    else byItem.set(itemId, new Set([due]))
  }
  return byItem
}

function* unpaidBills(
  item: Item,
  paid: Set<string> | undefined,
  start: string,
  overdue: boolean,
  end?: string,
): Generator<Event, void> {
  if (!item.due || item.mode === 'none') return
  const automatic = item.mode === 'auto' && item.unit !== 'once'
  for (let index = automatic ? indexAt(item, start) : 0; ; index++) {
    const date = occurrence(item, index)
    if (date.startsWith('+') || (end !== undefined && date > end)) return
    if (!paid?.has(date)) {
      if (date >= start || (overdue && !automatic))
        yield { item, date, kind: item.trial && index === 0 ? 'trial' : 'bill' }
      // Manual renewals stay on the first unpaid period, even outside the requested range.
      if (!automatic) return
    }
    if (item.unit === 'once') return
  }
}

export function nextDue(item: Item, payments: Payment[] | PaidPeriods, today: string) {
  const [next] = unpaidBills(item, paidPeriods(payments).get(item.id), today, true)
  return next?.date ?? ''
}

export function events(
  items: Item[],
  payments: Payment[] | PaidPeriods,
  start: string,
  end: string,
  overdue = false,
) {
  const paid = paidPeriods(payments)
  const out: Event[] = []
  for (const item of items) {
    if (item.status !== 'active') continue
    const exp = expiry(item)
    if (exp && exp <= end && (exp >= start || overdue)) out.push({ item, date: exp, kind: 'expiry' })
    for (const bill of unpaidBills(item, paid.get(item.id), start, overdue, end)) out.push(bill)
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
