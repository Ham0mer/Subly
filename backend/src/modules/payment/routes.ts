import { doc } from '../../plugins/openapi.ts'
import type { ApiPlugin, ById } from '../../types.ts'
import { getItem } from '../subscription/service.ts'
import { paymentFilters, paymentSchema, correction } from './schema.ts'
import { paymentService } from './service.ts'

export const paymentRoutes: ApiPlugin = async (app, options) => {
  const { store } = options
  const { record, paymentById, correct, remove } = paymentService(options)
  app.post<ById>(
    '/items/:id/pay',
    doc('记录付款（兼容旧版）', { body: paymentSchema, deprecated: true }),
    async (req) => record(req.params.id, req.body, true),
  )
  app.post<ById>(
    '/items/:id/payments',
    doc('记录付款', { body: paymentSchema, status: 201 }),
    async (req, reply) => {
      const payment = record(req.params.id, req.body)
      return reply
        .code(201)
        .header('Location', '/api/payments/' + payment.id)
        .send(payment)
    },
  )
  app.get<ById>('/items/:id/payments', doc('列出项目的付款'), async (req) =>
    store.payments(getItem(store, req.params.id).id),
  )
  app.get('/payments', doc('查询历史付款', { query: paymentFilters }), async (req) => {
    const { itemId } = paymentFilters.parse(req.query)
    return store.payments(itemId)
  })
  app.get<ById>('/payments/:id', doc('读取付款'), async (req) => paymentById(req.params.id))
  app.delete<ById>('/payments/:id', doc('删除付款', { status: 204 }), async (req, reply) => {
    remove(req.params.id)
    return reply.code(204).send()
  })
  app.put<ById>('/payments/:id', doc('更正付款金额和日期', { body: correction }), async (req) =>
    correct(req.params.id, req.body),
  )
  app.patch<ById>(
    '/payments/:id',
    doc('更正部分付款字段', { body: correction.partial().strict() }),
    async (req) => correct(req.params.id, req.body, true),
  )
}
