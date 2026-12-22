import { desc, eq, sql } from 'drizzle-orm'
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { sqliteTable, text } from 'drizzle-orm/sqlite-core'
import type { Notice } from '../../domain/model.ts'

const notices = sqliteTable('notices', {
  id: text().primaryKey(),
  value: text({ mode: 'json' }).$type<Notice>().notNull(),
})

export function notificationRepository(db: BetterSQLite3Database) {
  return {
    notice: (key: string) => db.select().from(notices).where(eq(notices.id, key)).get()?.value,
    notices: () =>
      db
        .select()
        .from(notices)
        .orderBy(desc(sql`json_extract(${notices.value}, '$.created')`))
        .all()
        .map((r) => r.value),
    notify: (value: Notice) =>
      db
        .insert(notices)
        .values({ id: value.key, value })
        .onConflictDoUpdate({ target: notices.id, set: { value } })
        .run(),
  }
}
