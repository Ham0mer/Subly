import { doc } from '../../plugins/openapi.ts'
import { partialItem, itemFilters, replacement } from './schema.ts'
import type { ApiPlugin, ById } from '../../types.ts'
import { getItem, subscriptionService } from './service.ts'

export const subscriptionRoutes: ApiPlugin = async (app, options) => {
  const { list, create, patch, replace, remove } = subscriptionService(options)
  app.get('/items', doc('查询订阅及资产', { query: itemFilters }), async (req) => list(req.query))
  app.get<ById>('/items/:id', doc('读取项目'), async (req) => getItem(options.store, req.params.id))
  app.post(
    '/items',
    doc('新建项目，可补记已付账期', { body: partialItem.required({ name: true }), status: 201 }),
    async (req, reply) => {
      const item = await create(req.body)
      return reply
        .code(201)
        .header('Location', '/api/items/' + item.id)
        .send(item)
    },
  )

  app.patch<ById>('/items/:id', doc('更新部分项目字段', { body: partialItem.strict() }), async (req) =>
    patch(req.params.id, req.body),
  )
  app.put<ById>('/items/:id', doc('替换项目', { body: replacement }), async (req) =>
    replace(req.params.id, req.body),
  )
  app.delete<ById>('/items/:id', doc('删除项目并保留付款历史'), async (req) => remove(req.params.id))
}
