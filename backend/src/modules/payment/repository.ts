import { eq, sql } from 'drizzle-orm'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { sqliteTable, text } from 'drizzle-orm/sqlite-core'
import type { Payment } from '../../domain/model.ts'

const payments = sqliteTable('payments', {
  id: text().primaryKey(),
  value: text({ mode: 'json' }).$type<Payment>().notNull(),
})

export function paymentRepository(db: BetterSQLite3Database) {
  return {
    payment: (id: string) => db.select().from(payments).where(eq(payments.id, id)).get()?.value,
    removePayment: (id: string) => db.delete(payments).where(eq(payments.id, id)).run(),
    payments: (itemId?: string) =>
      db
        .select()
        .from(payments)
        .where(
          itemId === undefined
            ? undefined
            : sql`json_extract(${payments.value}, '$.itemId') = ${itemId}`,
        )
        .all()
        .map((r) => r.value),
    pay: (value: Payment) =>
      db
        .insert(payments)
        .values({ id: value.id, value })
        .onConflictDoUpdate({ target: payments.id, set: { value } })
        .run(),
  }
}
