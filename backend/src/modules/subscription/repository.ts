import { eq } from 'drizzle-orm'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { sqliteTable, text } from 'drizzle-orm/sqlite-core'
import type { Item } from '../../domain/model.ts'

const items = sqliteTable('items', {
  id: text().primaryKey(),
  value: text({ mode: 'json' }).$type<Item>().notNull(),
})

export function subscriptionRepository(db: BetterSQLite3Database) {
  return {
    items: () =>
      db
        .select()
        .from(items)
        .all()
        .map((r) => r.value),
    item: (id: string) => db.select().from(items).where(eq(items.id, id)).get()?.value,
    save: (value: Item) =>
      db
        .insert(items)
        .values({ id: value.id, value })
        .onConflictDoUpdate({ target: items.id, set: { value } })
        .run(),
    remove: (id: string) => db.delete(items).where(eq(items.id, id)).run(),
  }
}
