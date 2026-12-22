import { addManualRate } from './service.ts'
import { doc } from '../../plugins/openapi.ts'
import type { ApiPlugin } from '../../types.ts'
import { Problem } from '../../errors.ts'
import { manualRate } from './schema.ts'

export const exchangeRoutes: ApiPlugin = async (app, { store, fx }) => {
  app.get('/rates', doc('获取手动与自动汇率'), async () => {
    const manual = store.settings().rates
    const automatic = fx.status()
    return { base: 'CNY', manual, automatic, effective: { ...automatic.rates, ...manual, CNY: 1 } }
  })
  app.post('/rates/refresh', doc('刷新自动汇率'), async () => {
    if (!fx.status().configured) throw new Problem('请先在服务与安全中设置汇率密钥')
    await fx.refresh(true)
    return fx.status()
  })
  app.put('/rates', doc('添加手动汇率', { body: manualRate }), async (req) =>
    addManualRate(store, req.body),
  )
}
