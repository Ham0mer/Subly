import { createHash } from 'node:crypto'
import { z } from 'zod'
import type { Store } from '../database/store.ts'

const defaults: Config = {
  mailEnabled: true,
  barkEnabled: true,
  telegramEnabled: true,
  scmaxEnabled: true,
  barkKey: '',
  telegramToken: '',
  telegramChat: '',
  scmaxKey: '',
  smtpHost: '',
  smtpPort: 465,
  smtpUser: '',
  smtpFrom: '',
  smtpPass: '',
  readKey: '',
  writeKey: '',
  exchangeKey: '',
  secure: false,
  sameSite: 'strict',
  origins: [],
}

export const digestKey = (key: string) => createHash('sha256').update(key).digest('hex')
const apiKey = z
  .string()
  .regex(/^[\x21-\x7e]{32,256}$/, 'API 密钥需为 32–256 位可见 ASCII 字符，不含空格')
  .transform(digestKey)
const origin = z
  .string()
  .trim()
  .max(512)
  .transform((value, ctx) => {
    const url = URL.parse(value)
    if (
      !url ||
      !/^https?:\/\/[^/?#\\@\s*]+\/?$/i.test(value) ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      !url.hostname
    ) {
      ctx.addIssue({ code: 'custom', message: '请填写完整的 HTTP(S) 来源，不含路径或通配符' })
      return z.NEVER
    }
    return url.origin
  })
const settings = z.strictObject({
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
    .regex(/^[a-z0-9._-]*$/i, '请填写邮件服务器主机名，不含协议和端口'),
  smtpPort: z.int().min(1).max(65535),
  smtpUser: z
    .string()
    .trim()
    .max(320)
    .regex(/^[^\r\n]*$/),
  smtpFrom: z.union([z.literal(''), z.email().max(320)]),
  secure: z.boolean(),
  sameSite: z.enum(['strict', 'none']),
  origins: z
    .array(origin)
    .max(32)
    .transform((list) => [...new Set(list)]),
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
    .regex(/^[\x21-\x7e]{1,1024}$/, '汇率密钥不能包含空格或换行')
    .nullable(),
  readKey: apiKey.nullable(),
  writeKey: apiKey.nullable(),
}

type ServiceSettings = z.infer<typeof settings>
type SecretName = keyof typeof credentials
export type Config = ServiceSettings & Record<SecretName, string>
type ServiceInfo = ServiceSettings & Record<SecretName, boolean>
export const servicePatch = settings.extend(credentials).partial()

// The private meta record must never be included in state, preferences or ledger exports.
export function services(store: Store): Config {
  const raw = store.get('services')
  return raw ? { ...defaults, ...JSON.parse(raw) } : { ...defaults }
}
export function serviceInfo(config: Config): ServiceInfo {
  const { smtpHost, smtpPort, smtpUser, smtpFrom, secure, sameSite, origins } = config
  return {
    smtpHost,
    smtpPort,
    smtpUser,
    smtpFrom,
    secure,
    sameSite,
    origins,
    mailEnabled: config.mailEnabled,
    barkEnabled: config.barkEnabled,
    telegramEnabled: config.telegramEnabled,
    scmaxEnabled: config.scmaxEnabled,
    telegramChat: config.telegramChat,
    barkKey: !!config.barkKey,
    telegramToken: !!config.telegramToken,
    scmaxKey: !!config.scmaxKey,
    smtpPass: !!config.smtpPass,
    exchangeKey: !!config.exchangeKey,
    readKey: !!config.readKey,
    writeKey: !!config.writeKey,
  }
}
function invalid(field: keyof Config, message: string) {
  return new z.ZodError([{ code: 'custom', path: [field], message }])
}
function configError(next: Config) {
  if (next.telegramToken && !next.telegramChat) return invalid('telegramChat', '请填写 Telegram 会话 ID')
  if (next.readKey && next.readKey === next.writeKey) return invalid('readKey', '只读和读写密钥必须不同')
  if (next.sameSite === 'none' && (!next.secure || !next.origins.length))
    return invalid('sameSite', '跨站 Cookie 需要 HTTPS 和显式配置的前端来源')
  if (!!next.smtpHost !== !!next.smtpFrom) return invalid('smtpHost', '请同时填写邮件服务器和发件邮箱')
  if ((next.smtpUser || next.smtpPass) && !next.smtpHost) return invalid('smtpHost', '请填写邮件服务器')
  if (next.smtpPass && !next.smtpUser) return invalid('smtpUser', '使用密码时需填写 SMTP 用户')
}
const storedDigest = z.string().regex(/^(?:[a-f0-9]{64})?$/)
// Stored API keys are already digests. Never hash them again on import.
export const storedConfig = settings
  .extend({
    readKey: storedDigest,
    writeKey: storedDigest,
    smtpPass: z.string().max(1024),
    exchangeKey: z.union([z.literal(''), credentials.exchangeKey.unwrap()]),
    barkKey: z.union([z.literal(''), credentials.barkKey.unwrap()]),
    telegramToken: z.union([z.literal(''), credentials.telegramToken.unwrap()]),
    scmaxKey: z.union([z.literal(''), credentials.scmaxKey.unwrap()]),
  })
  .refine((value) => !configError(value))

export function updateServices(store: Store, body: unknown) {
  const input = servicePatch.parse(body)
  return store.sqlite
    .transaction(() => {
      const current = services(store)
      // Missing secrets are kept. Only an explicit null removes one.
      const next = { ...current }
      for (const [name, value] of Object.entries(input)) {
        if (value !== undefined) Object.assign(next, { [name]: value ?? '' })
      }
      const error = configError(next)
      if (error) throw error
      if (
        current.smtpPass &&
        input.smtpPass === undefined &&
        (current.smtpHost !== next.smtpHost ||
          current.smtpPort !== next.smtpPort ||
          current.smtpUser !== next.smtpUser)
      )
        throw invalid('smtpPass', '变更邮件服务器或账号时，请重新输入或移除授权码')
      store.set('services', JSON.stringify(next))
      if (current.exchangeKey !== next.exchangeKey) {
        const previous = store.get('exchange')
        if (previous)
          store.set(
            'exchange',
            JSON.stringify({
              ...JSON.parse(previous),
              error: undefined,
              invalidKey: undefined,
              retryAt: undefined,
            }),
          )
      }
      return next
    })
    .immediate()
}
