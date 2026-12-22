import { z } from 'zod'

export const password = z.string().min(10, '密码至少需要 10 个字符').max(128)
export const loginSchema = z.object({ password: z.string().max(128), setup: z.boolean().default(false) })
export const passwordSchema = z.object({ current: password, password })
