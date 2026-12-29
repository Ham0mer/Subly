import { z } from 'zod'
const key = z
  .string()
  .regex(
    /^[\x21-\x7e]{32,256}$/,
    'API keys must contain 32–256 visible ASCII characters without spaces.',
  )
  .nullable()
const origin = z
  .string()
  .max(512)
  .refine(
    (value) => /^https?:\/\/[^/?#\\@\s*]+\/?$/i.test(value) && URL.canParse(value),
    'Enter a full HTTP(S) origin without a path or wildcard.',
  )
const settings = z.object({
  mailEnabled: z.boolean(),
  barkEnabled: z.boolean(),
  telegramEnabled: z.boolean(),
  scmaxEnabled: z.boolean(),
  telegramChat: z
    .string()
    .trim()
    .max(100)
    .regex(/^(?:-?\d+|@[A-Za-z0-9_]+)?$/, 'Enter a numeric chat ID or @channel.'),
  smtpHost: z
    .string()
    .trim()
    .max(253)
    .regex(/^[a-z0-9._-]*$/i, 'Enter the SMTP host without a protocol or port.'),
  smtpPort: z.int().min(1).max(65535),
  smtpFrom: z.union([z.literal(''), z.email().max(320)]),
  smtpUser: z
    .string()
    .trim()
    .max(320)
    .regex(/^[^\r\n]*$/),
  secure: z.boolean(),
  sameSite: z.enum(['strict', 'none']),
  origins: z.array(origin).max(32),
})
const credentials = {
  barkKey: z
    .string()
    .max(256)
    .regex(/^[A-Za-z0-9_-]+$/, 'Enter the Bark device key, without the URL.')
    .nullable(),
  telegramToken: z
    .string()
    .max(256)
    .regex(/^\d+:[a-zA-Z0-9_-]+$/, 'Enter a valid Telegram bot token.')
    .nullable(),
  scmaxKey: z
    .string()
    .max(512)
    .regex(/^scx-\d{1,20}-[a-zA-Z0-9_-]+$/, 'Enter a ServerChan Max SendKey starting with scx-.')
    .nullable(),
  smtpPass: z.string().min(1).max(1024).nullable(),
  exchangeKey: z
    .string()
    .regex(/^[\x21-\x7e]{1,1024}$/, 'Rate keys cannot contain spaces or line breaks.')
    .nullable(),
  readKey: key,
  writeKey: key,
}

export type SecretName = keyof typeof credentials
export type ServiceInfo = z.infer<typeof settings> & Record<SecretName, boolean>
export const serviceSchema = settings
  .extend(credentials)
  .partial()
  .refine((data) => !data.telegramToken || !!data.telegramChat, {
    message: 'Enter a numeric chat ID or @channel.',
    path: ['telegramChat'],
  })
  .refine((data) => !data.readKey || data.readKey !== data.writeKey, {
    message: 'Please use different API keys.',
    path: ['writeKey'],
  })
  .refine((data) => data.sameSite !== 'none' || (data.secure && data.origins?.length), {
    message: 'Cross-site cookies require HTTPS and an allowed origin.',
    path: ['sameSite'],
  })
  .refine((data) => !data.smtpPass || !!data.smtpUser, {
    message: 'Enter the SMTP username when using a password.',
    path: ['smtpUser'],
  })
export type ServiceFields = z.infer<typeof serviceSchema>
export const serviceFields = serviceSchema.keyof().options
