import { doc } from '../../plugins/openapi.ts'
import { eventRange, reportYear } from './schema.ts'
import type { ApiPlugin } from '../../types.ts'
import { statisticsService } from './service.ts'

export const statisticsRoutes: ApiPlugin = async (app, options) => {
  const { state, calendar, annual } = statisticsService(options)
  app.get('/state', doc('读取完整账本'), async () => state())
  app.get('/export', doc('导出账本'), async (_, reply) =>
    reply.header('Content-Disposition', 'attachment; filename="subly.json"').send(state()),
  )

  app.get('/events', doc('获取账期和到期事件', { query: eventRange }), async (req) =>
    calendar(req.query),
  )
  app.get('/reports/:year', doc('获取年度支出报表', { params: reportYear }), async (req) =>
    annual(req.params),
  )
}
