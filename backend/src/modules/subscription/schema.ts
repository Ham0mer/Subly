import { z } from 'zod'
import { itemSchema } from '../../domain/model.ts'

// The instruction applies to this write only. Never replay it on a later edit.
export const partialItem = z
  .object(itemSchema.shape)
  .partial()
  .extend({ backfill: z.boolean().optional() })
export const itemFilters = z
  .object({ kind: itemSchema.shape.kind.optional(), status: itemSchema.shape.status.optional() })
  .strict()

export const replacement = z.object(itemSchema.shape).extend({ backfill: z.boolean().optional() })
