import { z } from 'zod'
import { day, price, validAmount } from '../../../lib/ledger/model.ts'
export function paymentSchema(today: string, futureMessage: string, currency = 'CNY') {
  return z.object({
    amount: z
      .string()
      .trim()
      .min(1)
      .transform(Number)
      .pipe(price)
      .refine((value) => validAmount(value, currency), 'Check the decimal places for this currency.'),
    paid: day.refine((value) => value <= today, futureMessage),
  })
}
