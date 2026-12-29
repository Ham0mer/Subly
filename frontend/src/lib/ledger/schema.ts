import { currencies, currencyDigits } from './currencies.ts'
import { z } from 'zod'
import Decimal from 'decimal.js'

// Keep schema parsing compatible with a strict browser script policy.
z.config({ jitless: true })

export function recurringSubscription(item: { kind: string; unit: string; trial: boolean }) {
  return item.kind === 'subscription' && item.unit !== 'once' && !item.trial
}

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
export const interval = z.int().min(1).max(365)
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
export type Input = z.infer<typeof itemSchema>
