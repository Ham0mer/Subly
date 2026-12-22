import { doc } from '../../plugins/openapi.ts'
import { z } from 'zod'
import type { FastifyPluginAsync } from 'fastify'
import { stores, storeQuery, storeId } from './query.ts'
import { svg, labels, apple } from './service.ts'

const appQuery = z.object({ q: z.string().trim().max(800), region: z.enum(Object.keys(stores)) })

export const iconRoutes: FastifyPluginAsync = async (app) => {
  app.get('/icons/catalog', doc('获取本地图标目录'), async (_, reply) =>
    reply.header('Cache-Control', 'private, max-age=3600').send(labels),
  )
  app.get('/icons/apps', doc('搜索应用', { query: appQuery }), async (req, reply) => {
    const { q, region } = appQuery.parse(req.query)
    const query = storeQuery(q, region)
    if (!query) return reply.code(400).send({ error: '请输入应用名称、App Store 链接或应用 ID' })
    try {
      return (await apple(query)).map(({ id, name, developer }) => ({ id, name, developer }))
    } catch {
      return reply.code(503).send({ error: 'App Store 暂时无法访问，请稍后重试或使用本地图标' })
    }
  })
  app.get<{ Params: { id: string } }>(
    '/icons/image/:id',
    doc('下载图标', { image: true }),
    async (req, reply) => {
      const { id } = req.params
      const render = svg.get(id)
      if (render) {
        return reply
          .header('Cache-Control', 'private, max-age=604800')
          .header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox")
          .type('image/svg+xml')
          .send(render())
      }
      const match = storeId.exec(id)
      if (!match) return reply.code(404).send({ error: '图标不存在' })
      try {
        const [app] = await apple({ region: match[1], id: match[2] })
        if (!app) return reply.code(404).send({ error: '应用不存在' })
        const response = await fetch(app.art, { signal: AbortSignal.timeout(6000), redirect: 'error' })
        const mime = response.headers.get('content-type')?.split(';')[0]
        if (
          !response.ok ||
          !response.body ||
          !mime ||
          !['image/jpeg', 'image/png', 'image/webp'].includes(mime)
        )
          throw new Error('无效图片')
        const parts = []
        let size = 0
        for await (const chunk of response.body) {
          size += chunk.byteLength
          if (size > 512 * 1024) throw new Error('图标过大')
          parts.push(chunk)
        }
        return reply
          .header('Cache-Control', 'private, max-age=86400')
          .type(mime)
          .send(Buffer.concat(parts))
      } catch {
        return reply.code(502).send({ error: '暂时无法下载图标' })
      }
    },
  )
}
