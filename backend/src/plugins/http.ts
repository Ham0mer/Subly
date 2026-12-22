import { doc } from './openapi.ts'
import { accountRoutes, publicRoutes } from './policy.ts'
import { Problem } from '../errors.ts'
import { services, digestKey } from '../config/services.ts'
import { randomUUID, timingSafeEqual } from 'node:crypto'
import { LogController } from 'fastify'
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { z } from 'zod'
import type { Store } from '../database/store.ts'

z.config(z.locales.zhCN())
const codes: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
  429: 'RATE_LIMITED',
  500: 'INTERNAL_ERROR',
  502: 'UPSTREAM_ERROR',
  503: 'UNAVAILABLE',
}
export function httpOptions() {
  const level = z
    .enum(['debug', 'info', 'warn', 'error', 'silent'])
    .parse(process.env.LOG_LEVEL || (process.env.NODE_TEST_CONTEXT ? 'silent' : 'info'))
  return {
    bodyLimit: 64 * 1024,
    logger: { level },
    logController: new LogController({ disableRequestLogging: true }),
    requestIdHeader: false as const,
    genReqId: () => randomUUID(),
  }
}

export function installHttp(app: FastifyInstance, store: Store, dev: boolean) {
  app.setNotFoundHandler(async () => {
    throw new Problem('接口或文件不存在', 404)
  })
  app.setErrorHandler((err: Error & { statusCode?: number }, req, reply) => {
    if (err instanceof z.ZodError) {
      const issue = err.issues[0]
      return reply.code(400).send({
        code: 'VALIDATION_ERROR',
        error: '请检查输入：' + issue.path.join('.') + ' ' + issue.message,
      })
    }
    if (err instanceof Problem) return reply.code(err.statusCode).send({ error: err.message })
    if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500)
      return reply.code(err.statusCode).send({ error: '请求格式错误' })
    // Never serialize exception text, request bodies, headers, query strings or raw URLs.
    req.log.error({ category: err.name === 'SqliteError' ? 'database' : 'internal' }, '操作失败')
    return reply.code(500).send({ error: '操作失败，请查看服务日志' })
  })
  app.addHook('preSerialization', async (req, reply, payload) => {
    if (reply.statusCode < 400) return payload
    return {
      code: codes[reply.statusCode] || 'REQUEST_FAILED',
      ...(payload as object),
      requestId: req.id,
    }
  })
  app.addHook('onRequest', async (req, reply) => {
    reply
      .header('X-Request-ID', req.id)
      .header('X-Content-Type-Options', 'nosniff')
      .header('X-Frame-Options', 'DENY')
      .header('Referrer-Policy', 'no-referrer')
    if (!dev)
      reply.header(
        'Content-Security-Policy',
        "default-src 'self'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      )
    if (req.routeOptions.url?.startsWith('/api/')) reply.header('Cache-Control', 'no-store')
  })
  app.addHook('onResponse', async (req, reply) => {
    const status = reply.statusCode
    const route = req.routeOptions.url || 'unknown'
    if (status < 400 && (!route.startsWith('/api/') || route.startsWith('/api/health'))) return
    let level: 'error' | 'warn' | 'info' = 'info'
    if (status >= 500) level = 'error'
    else if (status >= 400) level = 'warn'
    req.log[level]({ method: req.method, route, status, ms: Math.round(reply.elapsedTime) }, 'HTTP')
  })
  const live = async () => ({ status: 'ok' })
  const ready = async () => {
    try {
      store.check()
    } catch {
      throw new Problem('数据库暂不可用', 503)
    }
    return { status: 'ok' }
  }
  app.get('/api/health/live', doc('进程存活检查'), live)
  app.get('/api/health/ready', doc('数据库就绪检查'), ready)
  app.get('/api/health', doc('就绪检查'), ready)
}

function identify(req: FastifyRequest, config: ReturnType<typeof services>) {
  const { readKey: read, writeKey: write } = config
  const matches = (value: string, expected: string) =>
    !!expected &&
    value.length === expected.length &&
    timingSafeEqual(Buffer.from(value), Buffer.from(expected))
  const auth = req.headers.authorization
  const header = req.headers['x-api-key']
  if (auth === undefined && header === undefined) return
  let value: string | undefined
  if (auth !== undefined && header === undefined) value = /^Bearer ([^\s]+)$/i.exec(auth)?.[1]
  else if (auth === undefined && typeof header === 'string') value = header
  if (value && /^[\x21-\x7e]{32,256}$/.test(value)) {
    const digest = digestKey(value)
    if (matches(digest, read)) return 'read'
    if (matches(digest, write)) return 'write'
  }
  throw new Problem('API Key 无效', 401)
}

export function accessControl(
  app: FastifyInstance,
  store: Store,
  isLoggedIn: (request: FastifyRequest) => boolean,
) {
  const cors = (req: FastifyRequest, reply: FastifyReply, origins: string[]) => {
    const origin = req.headers.origin
    reply.header('Vary', 'Origin')
    if (!origin || !origins.includes(origin)) return false
    reply
      .header('Access-Control-Allow-Origin', origin)
      .header('Access-Control-Allow-Credentials', 'true')
      .header('Access-Control-Expose-Headers', 'X-Request-ID, Location, Retry-After')
    return true
  }
  app.options('/api/*', async (req, reply) => {
    if (!services(store).origins.includes(req.headers.origin || ''))
      throw new Problem('未授权的前端来源', 403)
    return reply
      .header('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, PATCH, DELETE')
      .header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key, X-Subly')
      .header('Access-Control-Max-Age', '600')
      .code(204)
      .send()
  })
  app.addHook('onRequest', async (req, reply) => {
    const path = req.routeOptions.url
    if (!path?.startsWith('/api/')) return
    if (publicRoutes.has(path)) return
    const config = services(store)
    const allowed = cors(req, reply, config.origins)
    if (req.method === 'OPTIONS') return
    const safe = req.method === 'GET' || req.method === 'HEAD'
    const site = req.headers['sec-fetch-site']
    const origin = req.headers.origin
    if (
      !allowed &&
      (site === 'cross-site' ||
        (origin && site !== 'same-origin' && URL.parse(origin)?.host !== req.headers.host))
    )
      throw new Problem('未授权的前端来源', 403)
    const scope = identify(req, config)
    if (scope) {
      if (accountRoutes.has(path)) throw new Problem('账号操作请使用网页会话', 403)
      if (scope === 'read' && !safe) throw new Problem('只读 API Key 无写入权限', 403)
      return
    }
    if (path !== '/api/login' && path !== '/api/session' && !isLoggedIn(req))
      throw new Problem('请重新登录', 401)
    if (!safe && req.headers['x-subly'] !== '1') throw new Problem('请求来源无效', 403)
  })
}
