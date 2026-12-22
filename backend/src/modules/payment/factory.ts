import { randomUUID } from 'node:crypto'
import { convert, type Item, type Payment } from '../../domain/model.ts'

export function makePayment(
  item: Item,
  due: string,
  paid: string,
  amount: number,
  rate: number,
  automatic: boolean,
): Payment {
  return {
    id: randomUUID(),
    itemId: item.id,
    name: item.name,
    category: item.category,
    currency: item.currency,
    rate,
    automatic,
    due,
    paid,
    amount,
    cny: convert(amount, rate),
  }
}
