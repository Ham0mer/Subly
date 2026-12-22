import { z } from 'zod'
export const fileLimit = 32 * 1024 * 1024
export const backupFile = z.strictObject({
  format: z.literal('subly'),
  version: z.literal(1),
  salt: z.string().length(24),
  iv: z.string().length(16),
  tag: z.string().length(24),
  ciphertext: z.string().min(4).max(fileLimit),
})
export const backupForm = z
  .object({
    password: z.string().min(1, 'Enter your password').max(128),
    passphrase: z.string().min(10, 'At least 10 characters').max(256),
    repeat: z.string(),
    importing: z.boolean(),
  })
  .refine((v) => v.importing || v.password !== v.passphrase, {
    path: ['passphrase'],
    message: 'Use a different passphrase from your sign-in password.',
  })
  .refine((v) => v.importing || v.repeat === v.passphrase, {
    path: ['repeat'],
    message: 'Passphrases do not match.',
  })

export type BackupPreview = {
  token: string
  created: string
  items: number
  payments: number
  notices: number
  manualRates: number
  automaticRates: number
  origins: string[]
  secure: boolean
  channels: string[]
  apiKeys: number
}
