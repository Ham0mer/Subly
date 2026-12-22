import { expect, test } from 'vitest'
import { interfaceLanguage, toIntlLocale } from '../languages'
import { createFormats, formatNumber, formatCompactNumber, formatMoney } from '../../lib/format'

test.each([
  ['zhCN', 'zh-CN'],
  ['zhTW', 'zh-TW'],
  ['en', 'en-US'],
  ['ja', 'ja-JP'],
  ['ko', 'ko-KR'],
  ['fr', 'fr-FR'],
  ['de', 'de-DE'],
  ['invalid_locale_!', 'zh-CN'],
  ['zh-Hant-HK', 'zh-TW'],
])('%s 使用合法的 %s 地区格式并保留货币精度', (input, expected) => {
  const locale = toIntlLocale(input)
  expect(locale).toBe(expected)
  const displays = createFormats(locale)
  expect(displays.month('2028-01-01')).toBe(
    new Intl.DateTimeFormat(expected, { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(
      Date.UTC(2028, 0, 1),
    ),
  )
  expect(displays.daysOfWeek).toHaveLength(7)
  expect(displays.money(1234.5, 'USD')).toBe(formatMoney(1234.5, locale, 'USD'))
  expect(formatNumber(1234.56, locale)).toBe(new Intl.NumberFormat(expected).format(1234.56))
  expect(formatCompactNumber(25000, locale)).toBe(
    new Intl.NumberFormat(expected, { notation: 'compact' }).format(25000),
  )
  for (const [code, value, precision] of [
    ['KWD', 1.123, 3],
    ['CLF', 1.1234, 4],
  ] as const) {
    expect(displays.money(value, code)).toBe(
      new Intl.NumberFormat(expected, {
        style: 'currency',
        currency: code,
        minimumFractionDigits: 2,
        maximumFractionDigits: precision,
      }).format(value),
    )
  }
  expect(formatMoney(12.5, locale, 'JPY')).toBe(
    new Intl.NumberFormat(expected, {
      style: 'currency',
      currency: 'JPY',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(12.5),
  )
})
test('界面支持繁体地区和英语变体，未翻译地区回退简体中文', () => {
  expect(interfaceLanguage('zh-HK')).toBe('zh-TW')
  expect(interfaceLanguage('en-GB')).toBe('en')
  expect(interfaceLanguage('de')).toBe('zh-CN')
})
