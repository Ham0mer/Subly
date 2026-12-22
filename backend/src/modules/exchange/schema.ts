import { z } from 'zod'
import { currencies } from '../../domain/model.ts'

export const manualRate = z.object({
  currency: z.enum(currencies),
  rate: z.number().positive().max(100000),
})
