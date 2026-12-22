import { doc } from '../../plugins/openapi.ts'
import type { ApiPlugin, ById } from '../../types.ts'
import { domainQuery, lookup, checkAsset } from './service.ts'

export const assetRoutes: ApiPlugin = async (app, { store }) => {
  app.get('/domains/lookup', doc('查询注册信息与报价', { query: domainQuery }), async (req) =>
    lookup(store, req.query),
  )
  app.post<ById>('/items/:id/check', doc('检测域名或证书'), async (req) =>
    checkAsset(store, req.params.id),
  )
}
