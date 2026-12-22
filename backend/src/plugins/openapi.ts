import swagger from '@fastify/swagger'
import type { FastifyContextConfig, FastifyInstance, FastifySchema } from 'fastify'
import { z } from 'zod'
import { accountRoutes, publicRoutes, cookieName } from './policy.ts'

type Operation = {
  body?: z.ZodType
  query?: z.ZodType
  params?: z.ZodType
  status?: 201 | 204
  deprecated?: boolean
  image?: boolean
}

function input(schema: z.ZodType) {
  return z.toJSONSchema(schema, { io: 'input', target: 'openapi-3.0' })
}

function requirements(path: string, write: boolean): FastifySchema['security'] {
  if (publicRoutes.has(path) || path === '/api/session') return []
  if (path === '/api/login') return [{ csrf: [] }]
  const session: Record<string, string[]> = write ? { session: [], csrf: [] } : { session: [] }
  if (accountRoutes.has(path)) return [session]
  return [session, { apiKey: [] }, { bearerAuth: [] }]
}

// Convert Zod only while generating documentation. Runtime validation stays in each service.
export function doc(summary: string, options: Operation = {}): { config: FastifyContextConfig } {
  return {
    config: {
      swaggerTransform({ url, route }) {
        const { body, query, params, status = 200, deprecated, image } = options
        const schema: FastifySchema = {
          summary,
          tags: [url.split('/')[2]],
          security: requirements(url, route.method !== 'GET'),
          response: { [status]: { description: '成功' } },
        }
        if (body) schema.body = input(body)
        if (query) schema.querystring = input(query)
        if (params) schema.params = input(params)
        if (deprecated) schema.deprecated = true
        if (status === 201)
          schema.response = { 201: { description: '已创建', headers: { Location: { type: 'string' } } } }
        if (status === 204) schema.response = { 204: { description: '已删除', type: 'null' } }
        if (image) {
          schema.produces = ['image/svg+xml', 'image/jpeg', 'image/png', 'image/webp']
          schema.response = { 200: { description: '图标', type: 'string', format: 'binary' } }
        }
        return { schema, url }
      },
    },
  }
}

export async function installOpenApi(app: FastifyInstance) {
  await app.register(swagger, {
    openapi: {
      openapi: '3.0.3',
      info: {
        title: 'Subly API',
        version: '1.0.0',
        description:
          '日期使用账本时区。网页写入须发送 X-Subly: 1。密钥可读取业务数据，写入须使用读写密钥。',
      },
      components: {
        securitySchemes: {
          session: { type: 'apiKey', in: 'cookie', name: cookieName },
          csrf: { type: 'apiKey', in: 'header', name: 'X-Subly', description: '值为 1' },
          apiKey: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
          bearerAuth: { type: 'http', scheme: 'bearer' },
        },
      },
    },
    transform: ({ url, schema }) => ({
      url,
      schema: { ...schema, hide: !url.startsWith('/api/') || url === '/api/*' || schema?.hide },
    }),
  })
}
