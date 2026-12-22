import { z } from 'zod'
import { day } from '../../domain/model.ts'

export const eventRange = z.object({ start: day, end: day }).strict()
export const reportYear = z.object({ year: z.string().regex(/^(19\d\d|[2-9]\d{3})$/) })
