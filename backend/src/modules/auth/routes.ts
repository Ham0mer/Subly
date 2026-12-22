import { backupRoutes } from '../backup/routes.ts'
import { doc } from '../../plugins/openapi.ts'
import type { Store } from '../../database/store.ts'
import type { FastifyPluginAsync, FastifyReply } from 'fastify'
import { randomBytes } from 'node:crypto'
import { serviceInfo, services, updateServices, servicePatch } from '../../config/services.ts'
import { authService } from './service.ts'
import { cookieName } from '../../plugins/policy.ts'
import { loginSchema, passwordSchema } from './schema.ts'

export function createAuth(store: Store) {
  const { login, changePassword } = authService(store)
  const sessions = new Map<string, number>()
  const maxAge = 7 * 86400
  const loggedIn = (req: { cookies: Record<string, string | undefined> }) =>
    (sessions.get(req.cookies[cookieName] || '') || 0) > Date.now()
  function issueSession(reply: FastifyReply) {
    const { secure, sameSite } = services(store)
    const sid = randomBytes(32).toString('hex')
    sessions.set(sid, Date.now() + maxAge * 1000)
    reply.setCookie(cookieName, sid, { path: '/', httpOnly: true, maxAge, secure, sameSite })
  }

  const routes: FastifyPluginAsync = async (app) => {
    backupRoutes(app, store, login, loggedIn, () => sessions.clear())
    app.get('/admin/config', doc('查看服务配置和密钥配置状态'), async () => serviceInfo(services(store)))
    app.patch('/admin/config', doc('更新服务与访问策略', { body: servicePatch }), async (req, reply) => {
      const before = services(store)
      const saved = updateServices(store, req.body)
      if (saved.secure !== before.secure || saved.sameSite !== before.sameSite) {
        sessions.clear()
        issueSession(reply)
      }
      return serviceInfo(saved)
    })
    app.get('/session', doc('检查登录与初始化状态'), async (req) => ({
      authenticated: loggedIn(req),
      setup: !store.get('hash'),
    }))
    app.post('/login', doc('登录或初始化密码', { body: loginSchema }), async (req, reply) => {
      const limited = await login(req.body)
      if (limited)
        return reply
          .header('Retry-After', limited.retryAfter)
          .code(429)
          .send({ error: '尝试过于频繁，请稍后再试' })
      for (const [key, expires] of sessions) if (expires < Date.now()) sessions.delete(key)
      issueSession(reply)
      return { ok: true }
    })
    app.post('/logout', doc('结束当前会话'), async (req, reply) => {
      sessions.delete(req.cookies[cookieName]!)
      reply.clearCookie(cookieName, { path: '/' })
      return { ok: true }
    })
    app.put('/password', doc('修改密码并注销所有会话', { body: passwordSchema }), async (req, reply) => {
      await changePassword(req.body)
      sessions.clear()
      reply.clearCookie(cookieName, { path: '/' })
      return { ok: true }
    })
  }
  return { routes, loggedIn }
}
