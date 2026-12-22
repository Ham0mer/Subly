import { createCipheriv, createDecipheriv, randomBytes, randomUUID, scrypt } from 'node:crypto'
import type { z } from 'zod'
import type { Store } from '../../database/store.ts'
import { services } from '../../config/services.ts'
import { Problem } from '../../errors.ts'
import { maxBytes, snapshot, type Snapshot, type envelope } from './schema.ts'

const aad = Buffer.from('subly:1')
function derive(passphrase: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(passphrase, salt, 32, { N: 65536, r: 8, p: 2, maxmem: 128 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  )
}
function decode(text: string) {
  const bytes = Buffer.from(text, 'base64')
  if (bytes.toString('base64') !== text) throw new Error('Invalid encoding')
  return bytes
}
async function seal(data: Snapshot, passphrase: string) {
  const salt = randomBytes(16),
    iv = randomBytes(12)
  const key = await derive(passphrase, salt)
  try {
    const cipher = createCipheriv('aes-256-gcm', key, iv)
    cipher.setAAD(aad)
    const ciphertext = Buffer.concat([
      cipher.update(JSON.stringify(data), 'utf8'),
      cipher.final(),
    ]).toString('base64')
    if (ciphertext.length > maxBytes - 4096) throw new Problem('备份超过网页导入大小限制', 413)
    return {
      format: 'subly' as const,
      version: 1 as const,
      salt: salt.toString('base64'),
      iv: iv.toString('base64'),
      tag: cipher.getAuthTag().toString('base64'),
      ciphertext,
    }
  } finally {
    key.fill(0)
  }
}
async function open(file: z.infer<typeof envelope>, passphrase: string) {
  try {
    const salt = decode(file.salt),
      iv = decode(file.iv),
      tag = decode(file.tag)
    if (salt.length !== 16 || iv.length !== 12 || tag.length !== 16) throw new Error('Invalid length')
    const key = await derive(passphrase, salt)
    try {
      const cipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 })
      cipher.setAAD(aad)
      cipher.setAuthTag(tag)
      const clear = Buffer.concat([cipher.update(decode(file.ciphertext)), cipher.final()])
      return snapshot.parse(JSON.parse(clear.toString('utf8')))
    } finally {
      key.fill(0)
    }
  } catch {
    throw new Problem('备份口令错误或备份文件无效')
  }
}

export function backupService(store: Store) {
  const changes = () => store.sqlite.prepare('SELECT total_changes()').pluck().get() as number
  function create(device: Snapshot['device'], passphrase: string) {
    const data = snapshot.safeParse({
      created: new Date().toISOString(),
      device,
      settings: store.settings(),
      services: services(store),
      lastRun: store.get('lastRun') || '',
      exchange: JSON.parse(store.get('exchange') || '{"rates":{}}'),
      items: store.items(),
      payments: store.payments(),
      notices: store.notices(),
    })
    if (!data.success) throw new Problem('账本数据未通过备份校验')
    return seal(data.data, passphrase)
  }
  // Only the most recent preview can be committed, by the same authenticated session.
  let pending:
    | { session: string; token: string; revision: number; expires: number; data: Snapshot }
    | undefined
  let timer: NodeJS.Timeout | undefined
  function clear() {
    clearTimeout(timer)
    pending = undefined
  }
  async function preview(file: z.infer<typeof envelope>, passphrase: string, session: string) {
    const data = await open(file, passphrase)
    clear()
    const token = randomUUID()
    pending = { session, token, data, revision: changes(), expires: Date.now() + 300000 }
    timer = setTimeout(clear, 300000).unref()
    return {
      token,
      created: data.created,
      items: data.items.length,
      payments: data.payments.length,
      notices: data.notices.length,
      manualRates: Object.keys(data.settings.rates).length - 1,
      automaticRates: Object.keys(data.exchange.rates).length,
      secure: data.services.secure,
      origins: data.services.origins,
      apiKeys: Number(!!data.services.readKey) + Number(!!data.services.writeKey),
      channels: [
        data.services.smtpHost && 'SMTP',
        data.services.barkKey && 'Bark',
        data.services.telegramToken && 'Telegram',
        data.services.scmaxKey && 'SCMax',
      ].filter(Boolean),
    }
  }
  function restore(token: string, session: string) {
    if (
      !pending ||
      pending.token !== token ||
      pending.session !== session ||
      pending.expires <= Date.now()
    )
      throw new Problem('请重新预览备份', 409)
    const { data, revision } = pending
    clear()
    store.sqlite
      .transaction(() => {
        if (changes() !== revision) throw new Problem('账本已发生变化，请重新预览', 409)
        store.sqlite.exec('DELETE FROM notices; DELETE FROM payments; DELETE FROM items;')
        for (const item of data.items) store.save(item)
        for (const payment of data.payments) store.pay(payment)
        for (const notice of data.notices) store.notify(notice)
        for (const name of ['services', 'settings', 'exchange'] as const)
          store.set(name, JSON.stringify(data[name]))
        store.set('lastRun', data.lastRun)
      })
      .immediate()
    store.restored()
    return { ok: true, device: data.device }
  }
  return { create, preview, restore, clear }
}
