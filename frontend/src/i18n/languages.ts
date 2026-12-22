export const languages = { 'zh-CN': '简体中文', 'zh-TW': '繁體中文', en: 'English' } as const
export type Language = keyof typeof languages

const locales: Record<string, string> = {
  zhCN: 'zh-CN',
  zhTW: 'zh-TW',
  en: 'en-US',
  ja: 'ja-JP',
  ko: 'ko-KR',
  fr: 'fr-FR',
  de: 'de-DE',
}
export function toIntlLocale(language?: string): string {
  if (!language) return 'zh-CN'
  if (Object.hasOwn(locales, language)) return locales[language]
  try {
    const [locale] = Intl.getCanonicalLocales(language.replaceAll('_', '-'))
    if (!locale || !Intl.NumberFormat.supportedLocalesOf(locale).length) return 'zh-CN'
    if (/^zh-(Hant|TW|HK|MO)\b/i.test(locale)) return 'zh-TW'
    if (/^zh\b/i.test(locale)) return 'zh-CN'
    return locale
  } catch {
    return 'zh-CN'
  }
}
export function interfaceLanguage(code: string): Language {
  const locale = toIntlLocale(code)
  if (locale.startsWith('en')) return 'en'
  if (locale === 'zh-TW') return 'zh-TW'
  return 'zh-CN'
}
