import { test } from 'node:test'
import assert from 'node:assert/strict'
import Database from 'better-sqlite3'
import { openStore } from '../src/database/store.ts'
import { migrate, version, schemaVersion, checkSchema } from '../src/database/migrations.ts'

function legacy() {
  const db = new Database(':memory:')
  for (const table of ['items', 'payments', 'notices', 'meta'])
    db.exec('CREATE TABLE ' + table + ' (id TEXT PRIMARY KEY, value TEXT NOT NULL)')
  return db
}
test('新库、旧库、重复升级和更高版本保护', (t) => {
  const fresh = openStore(':memory:')
  t.after(() => fresh.close())
  assert.equal(version(fresh.sqlite), schemaVersion)
  fresh.check()
  const db = legacy()
  t.after(() => db.close())
  db.prepare('INSERT INTO meta VALUES (?,?)').run('hash', 'retained')
  db.prepare('INSERT INTO items VALUES (?,?)').run('a', '{"name":"保留原记录"}')
  migrate(db)
  migrate(db)
  assert.equal(version(db), schemaVersion)
  assert.deepEqual(db.prepare('select value from items').get(), { value: '{"name":"保留原记录"}' })
  assert.deepEqual(db.prepare('select value from meta').get(), { value: 'retained' })
  assert.equal(
    db.prepare("select name from sqlite_schema where name='payments_by_item'").pluck().get(),
    'payments_by_item',
  )
  db.pragma('user_version = 999')
  assert.throws(() => migrate(db), /不兼容/)
  assert.throws(() => checkSchema(db, true), /不兼容/)
  assert.equal(version(db), 999)
})
test('迁移中断回滚版本及已经执行的 DDL，不接管非账本库', (t) => {
  const db = legacy()
  t.after(() => db.close())
  db.exec("INSERT INTO notices VALUES ('a','invalid json')")
  assert.throws(() => migrate(db), /malformed JSON/i)
  assert.equal(version(db), 0)
  assert.equal(
    db.prepare("select name from sqlite_schema where name='payments_by_item'").get(),
    undefined,
  )
  assert.equal(db.prepare('select value from notices').pluck().get(), 'invalid json')
  const other = new Database(':memory:')
  t.after(() => other.close())
  other.exec('CREATE TABLE unrelated(id TEXT)')
  assert.throws(() => migrate(other))
  assert.equal(version(other), 0)
})
