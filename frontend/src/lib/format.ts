import { currencyDigits } from './ledger/currencies'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { toIntlLocale } from '../i18n/languages'

export function formatNumber(value: number, locale: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(locale, options).format(value)
}
export function formatCompactNumber(value: number, locale: string): string {
  return formatNumber(value, locale, { notation: 'compact' })
}
function moneyOptions(currency: string): Intl.NumberFormatOptions {
  return {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: currencyDigits(currency),
  }
}
export function formatMoney(value: number, locale: string, currency = 'CNY'): string {
  return formatNumber(value, locale, moneyOptions(currency))
}
export function createFormats(locale: string) {
  const number = new Intl.NumberFormat(locale)
  const rate = new Intl.NumberFormat(locale, { maximumSignificantDigits: 7, useGrouping: false })
  const currencies = new Map<string, Intl.NumberFormat>()
  const money = (value: number, currency = 'CNY') => {
    let formatter = currencies.get(currency)
    if (!formatter) {
      formatter = new Intl.NumberFormat(locale, moneyOptions(currency))
      currencies.set(currency, formatter)
    }
    return formatter.format(value)
  }
  const day = (iso: string, options: Intl.DateTimeFormatOptions) =>
    new Date(iso).toLocaleDateString(locale, { ...options, timeZone: 'UTC' })
  return {
    locale,
    number: number.format,
    money,
    formatRate: rate.format,
    day,
    month: (date: string) => day(date, { month: 'long', year: 'numeric' }),
    weekday: (date: string) => day(date, { weekday: 'short' }),
    daysOfWeek: Array.from({ length: 7 }, (_, idx) =>
      day('2024-01-0' + (idx + 1), { weekday: locale.startsWith('zh') ? 'narrow' : 'short' }),
    ),
  }
}

export function useFormats() {
  const { i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  return useMemo(() => createFormats(locale), [locale])
}
