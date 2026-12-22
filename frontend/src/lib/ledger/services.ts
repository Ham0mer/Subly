// Only these non-secret settings and presence flags may be returned to a signed-in browser.
export type ServiceSettings = {
  mailEnabled: boolean
  barkEnabled: boolean
  telegramEnabled: boolean
  scmaxEnabled: boolean
  telegramChat: string
  smtpHost: string
  smtpPort: number
  smtpUser: string
  smtpFrom: string
  secure: boolean
  sameSite: 'strict' | 'none'
  origins: string[]
}
export type SecretName =
  | 'barkKey'
  | 'telegramToken'
  | 'scmaxKey'
  | 'smtpPass'
  | 'exchangeKey'
  | 'readKey'
  | 'writeKey'
export type ServiceInfo = ServiceSettings & Record<SecretName, boolean>
export type ServicePatch = Partial<ServiceSettings & Record<SecretName, string | null>>
