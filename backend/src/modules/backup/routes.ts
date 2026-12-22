import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { Store } from '../../database/store.ts'
import { doc } from '../../plugins/openapi.ts'
import { cookieName } from '../../plugins/policy.ts'
import { Problem } from '../../errors.ts'
import type { authService } from '../auth/service.ts'
import { backupService } from './service.ts'
import { maxBytes, exportInput, previewInput, restoreInput } from './schema.ts'

export function backupRoutes(
  app: FastifyInstance,
  store: Store,
  login: ReturnType<typeof authService>['login'],
  loggedIn: (req: FastifyRequest) => boolean,
  revoke: () => void,
) {
  const backup = backupService(store)
  app.addHook('onClose', async () => backup.clear())
  let busy = false
  async function verified<T>(req: FastifyRequest, password: string, operation: () => Promise<T>) {
    if (busy) throw new Problem('备份操作进行中', 409)
    busy = true
    try {
      if (await login({ password })) throw new Problem('尝试过于频繁，请稍后再试', 429)
      if (!loggedIn(req)) throw new Problem('请重新登录', 401)
      const result = await operation()
      if (!loggedIn(req)) throw new Problem('请重新登录', 401)
      return result
    } finally {
      busy = false
    }
  }
  app.post('/admin/backup/export', doc('导出加密备份', { body: exportInput }), async (req, reply) => {
    const { device, password, passphrase } = exportInput.parse(req.body)
    if (password === passphrase) throw new Problem('备份口令必须与登录密码不同')
    reply.header('Content-Disposition', 'attachment; filename="subly.backup.json"')
    return verified(req, password, () => backup.create(device, passphrase))
  })
  app.post(
    '/admin/backup/preview',
    { ...doc('解密并预览备份', { body: previewInput }), bodyLimit: maxBytes },
    async (req) => {
      const { file, password, passphrase } = previewInput.parse(req.body)
      return verified(req, password, () => backup.preview(file, passphrase, req.cookies[cookieName]!))
    },
  )
  app.post(
    '/admin/backup/restore',
    doc('确认整体替换并注销会话', { body: restoreInput }),
    async (req, reply) => {
      const { token } = restoreInput.parse(req.body)
      if (!loggedIn(req)) throw new Problem('请重新登录', 401)
      const result = backup.restore(token, req.cookies[cookieName]!)
      revoke()
      reply.clearCookie(cookieName, { path: '/' })
      return result
    },
  )
}
