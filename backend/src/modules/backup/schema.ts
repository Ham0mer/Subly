import { z } from 'zod'
import { storedConfig } from '../../config/services.ts'
import {
  day,
  price,
  validAmount,
  convert,
  settingsSchema,
  itemSchema,
  currencies,
  rateFor,
} from '../../domain/model.ts'

export const maxBytes = 32 * 1024 * 1024
const device = z.strictObject({ language: z.enum(['zh-CN', 'zh-TW', 'en']), ios: z.boolean() })
const passphrase = z.string().min(10).max(256)
const auth = { password: z.string().min(1).max(128), passphrase }
export const exportInput = z.strictObject({ ...auth, device })
export const envelope = z.strictObject({
  format: z.literal('subly'),
  version: z.literal(1),
  salt: z.string().length(24),
  iv: z.string().length(16),
  tag: z.string().length(24),
  ciphertext: z.string().min(4).max(maxBytes),
})
export const previewInput = z.strictObject({ ...auth, file: envelope })
export const restoreInput = z.strictObject({ token: z.uuid(), confirm: z.literal(true) })
const id = z
  .string()
  .min(1)
  .max(150)
  .regex(/^[A-Za-z0-9_-]+$/)
const text = z.string().max(4096)
const amount = z.number().nonnegative().nullable()
const item = itemSchema
  .safeExtend({
    id,
    checked: z.iso.datetime({ offset: true }).optional(),
    detected: day.optional(),
    registered: day.optional(),
    registrar: text.optional(),
    issuer: text.optional(),
    error: text.optional(),
    quoteError: text.optional(),
    domainQuote: z
      .strictObject({
        suffix: text,
        code: text,
        registrar: text,
        currency: z.string().regex(/^[A-Z]{3}$/),
        register: amount,
        registerCny: amount,
        renew: amount,
        renewCny: amount,
        updatedAt: text,
      })
      .optional(),
  })
  .strict()
const rate = z.number().positive().max(100000)
const payment = z
  .strictObject({
    id,
    itemId: id,
    name: text,
    category: text,
    due: day,
    paid: day,
    currency: z.enum(currencies),
    amount: price,
    rate,
    cny: z.number().nonnegative(),
    automatic: z.boolean().optional(),
    backfilled: z.boolean().optional(),
  })
  .refine(
    (p) =>
      validAmount(p.amount, p.currency) &&
      (p.currency !== 'CNY' || p.rate === 1) &&
      convert(p.amount, p.rate) === p.cny,
  )
const status = z.enum(['pending', 'sent', 'off', 'failed'])
const retries = { attempts: z.int().min(0).max(4), nextTry: z.int().nonnegative() }
const notice = z.strictObject({
  key: z.string().min(1).max(512),
  title: text,
  message: text,
  created: z.iso.datetime({ offset: true }),
  read: z.boolean(),
  mail: status,
  ...retries,
  push: z
    .partialRecord(z.enum(['bark', 'telegram', 'scmax']), z.strictObject({ status, ...retries }))
    .optional(),
})
const time = z.int().nonnegative().optional()
const exchange = z.strictObject({
  retained: z.array(z.enum(currencies)).optional(),
  rates: z.partialRecord(z.enum(currencies), rate),
  syncedAt: time,
  checkedAt: time,
  observedAt: z.iso.datetime({ offset: true }).optional(),
  delayedMinutes: time,
  error: text.optional(),
  retryAt: time,
  invalidKey: z.boolean().optional(),
})
export const snapshot = z
  .strictObject({
    created: z.iso.datetime(),
    device,
    settings: settingsSchema.strict(),
    services: storedConfig,
    lastRun: z.union([z.literal(''), day]),
    exchange,
    items: z.array(item),
    payments: z.array(payment),
    notices: z.array(notice),
  })
  .refine(
    (data) =>
      new Set(data.items.map((i) => i.id)).size === data.items.length &&
      new Set(data.payments.map((p) => p.id)).size === data.payments.length &&
      new Set(data.payments.map((p) => p.itemId + ':' + p.due)).size === data.payments.length &&
      new Set(data.notices.map((n) => n.key)).size === data.notices.length &&
      data.items.every((i) => !i.amount || rateFor(data.settings, i.currency, data.exchange)),
  )
export type Snapshot = z.infer<typeof snapshot>
