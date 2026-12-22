import type Database from 'better-sqlite3'

type Db = Database.Database
const tables = ['items', 'payments', 'notices', 'meta'] as const
// Append new steps. Never change the meaning of a released version.
const steps: ((db: Db) => void)[] = [
  (db) => {
    for (const table of tables)
      db.exec('CREATE TABLE IF NOT EXISTS ' + table + ' (id TEXT PRIMARY KEY, value TEXT NOT NULL)')
  },
  (db) => {
    db.exec(`
      CREATE INDEX payments_by_item ON payments(json_extract(value, '$.itemId'));
      CREATE INDEX notices_by_date ON notices(json_extract(value, '$.created') DESC);
    `)
  },
]
export const schemaVersion = steps.length
export function version(db: Db) {
  return db.pragma('user_version', { simple: true }) as number
}
export function checkSchema(db: Db, allowOlder = false) {
  const current = version(db)
  if (current < 0 || current > schemaVersion)
    throw new Error('数据库版本不兼容，请使用匹配的 Subly 版本')
  if (!allowOlder && current !== schemaVersion) throw new Error('数据库需要升级')
  for (const table of tables) db.prepare('SELECT id,value FROM ' + table + ' LIMIT 1').get()
}
export function migrate(db: Db) {
  db.transaction(() => {
    const current = version(db)
    if (current < 0 || current > schemaVersion)
      throw new Error('数据库版本不兼容，请使用匹配的 Subly 版本')
    if (current === 0) {
      const existing = db
        .prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'")
        .all()
      // Only adopt a complete pre-versioning Subly ledger, never silently repair missing tables.
      if (existing.length) checkSchema(db, true)
    }
    for (let index = current; index < steps.length; index++) {
      steps[index](db)
      db.pragma('user_version = ' + (index + 1))
    }
    checkSchema(db)
  }).immediate()
}
