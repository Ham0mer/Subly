import { subscriptionRepository } from '../modules/subscription/repository.ts'
import { paymentRepository } from '../modules/payment/repository.ts'
import { notificationRepository } from '../modules/notification/repository.ts'
import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { sqliteTable, text } from 'drizzle-orm/sqlite-core'
import { eq } from 'drizzle-orm'
import { migrate, checkSchema, version } from './migrations.ts'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { defaults, type Settings } from '../domain/model.ts'

export const dbPath = () => resolve(process.env.DATA_DIR || 'data', 'subly.sqlite')
const meta = sqliteTable('meta', { id: text().primaryKey(), value: text().notNull() })
export function openStore(path = dbPath()) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const sqlite = new Database(path)
  try {
    migrate(sqlite)
    sqlite.pragma('journal_mode = WAL')
  } catch (error) {
    sqlite.close()
    throw error
  }
  const db = drizzle(sqlite)
  const get = (key: string) => db.select().from(meta).where(eq(meta.id, key)).get()?.value
  const set = (id: string, value: string) =>
    db.insert(meta).values({ id, value }).onConflictDoUpdate({ target: meta.id, set: { value } }).run()
  let generation = 0
  return {
    get generation() {
      return generation
    },
    restored: () => {
      generation++
    },
    sqlite,
    check: () => {
      checkSchema(sqlite)
      if (sqlite.pragma('query_only', { simple: true })) throw new Error('数据库为只读模式')
    },
    get,
    set,
    createPassword: (value: string) =>
      db.insert(meta).values({ id: 'hash', value }).onConflictDoNothing().run().changes === 1,
    settings: (): Settings => JSON.parse(get('settings') || JSON.stringify(defaults)),
    ...subscriptionRepository(db),
    ...paymentRepository(db),
    ...notificationRepository(db),
    close: () => sqlite.close(),
  }
}
export type Store = ReturnType<typeof openStore>

if (import.meta.main) {
  process.umask(0o077)
  const store = openStore()
  console.log('SQLite 结构版本', version(store.sqlite))
  store.close()
}
