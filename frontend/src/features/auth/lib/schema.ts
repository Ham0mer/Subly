import { z } from 'zod'

const password = z
  .string()
  .min(10, 'Password must be 10–128 characters.')
  .max(128, 'Password must be 10–128 characters.')
export function loginSchema(setup: boolean) {
  return z
    .object({ password, confirm: z.string() })
    .refine((values) => !setup || values.confirm === values.password, {
      path: ['confirm'],
      message: 'Passwords do not match',
    })
}
export const passwordSchema = z.object({ current: password, password })
export type PasswordFields = z.infer<typeof passwordSchema>
