import { Problem } from '../../errors.ts'
import type { Store } from '../../database/store.ts'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { password, loginSchema, passwordSchema } from './schema.ts'

async function hash(raw: string, salt = randomBytes(16).toString('hex')) {
  const digest = await new Promise<Buffer>((resolve, reject) =>
    scrypt(raw, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (err, key) =>
      err ? reject(err) : resolve(key),
    ),
  )
  return salt + ':' + digest.toString('hex')
}

export function authService(store: Store) {
  const failures: number[] = []
  async function login(data: unknown) {
    const body = loginSchema.parse(data)
    const previous = store.get('hash')
    if (previous && body.setup) throw new Problem('已设置过密码，请刷新后登录')
    if (!previous && !body.setup) throw new Problem('请先设置密码')
    while (failures.length && failures[0] < Date.now() - 60000) failures.shift()

    if (failures.length >= 8) return { retryAfter: Math.ceil((failures[0] + 60000 - Date.now()) / 1000) }
    failures.push(Date.now())
    const candidate = await hash(
      previous ? body.password : password.parse(body.password),
      previous?.split(':')[0],
    )
    if (!previous) {
      if (!store.createPassword(candidate)) throw new Problem('已设置过密码，请刷新后登录', 409)
    } else if (
      previous !== store.get('hash') ||
      !timingSafeEqual(Buffer.from(candidate), Buffer.from(previous))
    ) {
      throw new Problem('密码错误')
    }
    failures.length = 0
  }
  async function changePassword(data: unknown) {
    const body = passwordSchema.parse(data)
    const previous = store.get('hash')!
    if ((await hash(body.current, previous.split(':')[0])) !== previous) throw new Problem('原密码错误')
    const next = await hash(body.password)
    if (store.get('hash') !== previous) throw new Problem('密码已变更')
    store.set('hash', next)
  }
  return { login, changePassword }
}
