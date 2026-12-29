import { z } from 'zod'
import { pushChannels } from '../../domain/model.ts'

export const noticeFilters = z.object({ read: z.enum(['true', 'false']).optional() }).strict()
export const noticeUpdate = z.object({ read: z.boolean() }).strict()
export const testChannel = z.strictObject({ channel: z.enum(['mail', ...pushChannels]) })
