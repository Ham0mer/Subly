import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { expect, test } from 'vitest'

function lint(code: string) {
  const root = resolve(import.meta.dirname, '../../../..')
  const folder = mkdtempSync(resolve(tmpdir(), 'subly-locale-'))
  const file = resolve(folder, 'locale.ts')
  try {
    writeFileSync(file, code)
    return spawnSync(resolve(root, 'node_modules/.bin/oxlint'), ['-c', 'tools/oxlint.json', file], {
      cwd: root,
      encoding: 'utf8',
    })
  } finally {
    rmSync(file, { force: true })
    rmSync(folder, { recursive: true })
  }
}
test('地区规则拒绝未经转换的语言、解构别名、间接赋值和非法固定标签', () => {
  const result = lint(`
 const {language:chosen}=i18n
 const selected=chosen
 let value
 value=i18n.resolvedLanguage
 new Intl.NumberFormat(i18n.language)
 now.toLocaleDateString(selected)
 formatNumber(2,value)
 formatMoney(2,'zhTW')
 new Intl.DateTimeFormat('zhCN')
 formatCompactNumber(42, 'bad_locale')
 `)
  expect(result.status).toBe(1)
  expect(
    (result.stdout + result.stderr).match(/project\(intl-locale\)|project\/intl-locale/g),
  ).toHaveLength(6)
})
test('地区规则允许合法标签、转换后的地区以及省略语言参数', () => {
  const result = lint(`
 const {language:chosen}=i18n
 const locale=toIntlLocale(chosen)
 new Intl.NumberFormat(locale)
 now.toLocaleDateString('zh-TW')
 formatMoney(2,locale)
 now.toLocaleString()
 `)
  expect(result.status, result.stdout + result.stderr).toBe(0)
})
