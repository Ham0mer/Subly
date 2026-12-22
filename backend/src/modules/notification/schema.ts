import { z } from 'zod'

export const noticeFilters = z.object({ read: z.enum(['true', 'false']).optional() }).strict()
export const noticeUpdate = z.object({ read: z.boolean() }).strict()
export const testChannel = z.object({ channel: z.enum(['mail', 'bark', 'telegram', 'scmax']) }).strict()
