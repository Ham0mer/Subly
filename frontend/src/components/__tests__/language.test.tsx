// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import i18n from '../../i18n'
import { useFormats } from '../../lib/format'
import { LanguageSelect } from '../LanguageSelect'
import zhCN from '../../i18n/zh-CN.json'
import zhTW from '../../i18n/zh-TW.json'

afterEach(async () => {
  cleanup()
  localStorage.removeItem('subly.language')
  await i18n.changeLanguage('zh-CN')
})
function Example() {
  const { month, money } = useFormats()
  return (
    <>
      <LanguageSelect />
      <output>
        {month('2028-02-01')} · {money(26)}
      </output>
    </>
  )
}
test('切换语言后，当前月份和金额即时更新，并记住浏览器的选择', async () => {
  render(<Example />)
  const select = screen.getByRole('combobox')
  fireEvent.click(select)
  fireEvent.click(await screen.findByRole('option', { name: 'English' }))
  expect(await screen.findByText('February 2028 · CN¥26.00')).toBeTruthy()
  expect(document.documentElement.lang).toBe('en-US')
  fireEvent.click(select)
  fireEvent.click(await screen.findByRole('option', { name: '繁體中文' }))
  expect(await screen.findByRole('combobox', { name: '介面語言' })).toBeTruthy()
  expect(screen.getByRole('status').textContent).toContain('2028年2月')
  expect(localStorage.getItem('subly.language')).toBe('zh-TW')
  expect(document.documentElement.lang).toBe('zh-TW')
})
test('繁简词条齐全，日期、金额和动态标签保留原有占位符', () => {
  expect(Object.keys(zhTW).sort()).toEqual(Object.keys(zhCN).sort())
  const slots = (value: string) => value.match(/{{[^}]+}}/g)?.sort() ?? []
  for (const dict of [zhCN, zhTW]) {
    for (const [key, value] of Object.entries(dict)) {
      expect(value.trim(), key).not.toBe('')
      expect(slots(value), key).toEqual(slots(key))
    }
  }
})
