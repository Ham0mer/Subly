import { dbPath } from './store.ts'
import { checkSchema } from './migrations.ts'
import { dirname, resolve } from 'node:path'
import { existsSync, mkdirSync, renameSync, copyFileSync, constants } from 'node:fs'
import Database from 'better-sqlite3'
process.umask(0o077)
const file = dbPath()
const backups = resolve(dirname(file), 'backups')
mkdirSync(backups, { recursive: true })
const stamp = new Date().toISOString().replace(/:/g, '-')
const target = resolve(backups, stamp + '.sqlite')
const source = process.argv[2]
if (source) {
  if (existsSync(file + '-wal') || existsSync(file + '-shm'))
    throw new Error('请先正常停止应用并确认 WAL 已合并')
  const db = new Database(source, { readonly: true, fileMustExist: true })
  try {
    if (db.pragma('integrity_check', { simple: true }) !== 'ok') throw new Error('备份文件损坏')
    checkSchema(db, true)
  } finally {
    db.close()
  }
  const temp = file + '.restore-' + stamp
  copyFileSync(source, temp, constants.COPYFILE_EXCL)
  if (existsSync(file)) copyFileSync(file, target, constants.COPYFILE_EXCL)
  renameSync(temp, file)
  console.log('已从备份恢复', source)
} else {
  const db = new Database(file, { fileMustExist: true })
  await db.backup(target)
  db.close()
  console.log('已备份', target)
}
