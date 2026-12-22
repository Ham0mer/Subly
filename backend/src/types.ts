import type { FastifyPluginAsync } from 'fastify'
import type { Store } from './database/store.ts'
import type { RateService } from './modules/exchange/service.ts'

export type Services = { store: Store; fx: RateService }
export type ApiPlugin = FastifyPluginAsync<Services>
export type ById = { Params: { id: string } }
