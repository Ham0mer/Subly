import { z } from 'zod'
import { price, day } from '../../domain/model.ts'

export const paymentSchema = z.object({ amount: price, paid: day, due: day })
export const correction = paymentSchema.omit({ due: true })
export const paymentFilters = z.object({ itemId: z.string().min(1).max(100).optional() }).strict()
