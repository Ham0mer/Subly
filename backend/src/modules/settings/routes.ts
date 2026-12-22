import { doc } from '../../plugins/openapi.ts'
import type { ApiPlugin } from '../../types.ts'
import { settingsSchema } from '../../domain/model.ts'
import { updateSettings } from './service.ts'

export const settingsRoutes: ApiPlugin = async (app, options) => {
  const { store } = options
  app.get('/settings', doc('读取账本设置'), async () => store.settings())
  app.put('/settings', doc('替换账本设置', { body: settingsSchema }), async (req) =>
    updateSettings(options, req.body),
  )
  app.patch('/settings', doc('更新部分设置', { body: settingsSchema.partial().strict() }), async (req) =>
    updateSettings(options, {
      ...store.settings(),
      ...settingsSchema.partial().strict().parse(req.body),
    }),
  )
}
