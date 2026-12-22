import { installOpenApi } from './plugins/openapi.ts'
import Fastify from 'fastify'
import cookie from '@fastify/cookie'
import type { Store } from './database/store.ts'
import { accessControl, httpOptions, installHttp } from './plugins/http.ts'
import { createAuth } from './modules/auth/routes.ts'
import { iconRoutes } from './modules/icon/routes.ts'
import { rateService } from './modules/exchange/service.ts'
import { subscriptionRoutes } from './modules/subscription/routes.ts'
import { paymentRoutes } from './modules/payment/routes.ts'
import { assetRoutes } from './modules/asset/routes.ts'
import { exchangeRoutes } from './modules/exchange/routes.ts'
import { settingsRoutes } from './modules/settings/routes.ts'
import { statisticsRoutes } from './modules/statistics/routes.ts'
import { notificationRoutes } from './modules/notification/routes.ts'

export async function api(store: Store, dev = false, fx = rateService(store)) {
  const app = Fastify(httpOptions())
  await installOpenApi(app)
  installHttp(app, store, dev)
  await app.register(cookie)

  const auth = createAuth(store)
  accessControl(app, store, auth.loggedIn)
  app.get('/api/openapi.json', { schema: { hide: true } }, async () => app.swagger())
  const prefix = '/api'
  app.register(auth.routes, { prefix })
  app.register(iconRoutes, { prefix })
  const options = { prefix, store, fx }
  app.register(subscriptionRoutes, options)
  app.register(paymentRoutes, options)
  app.register(assetRoutes, options)
  app.register(exchangeRoutes, options)
  app.register(settingsRoutes, options)
  app.register(statisticsRoutes, options)
  app.register(notificationRoutes, options)
  return app
}
