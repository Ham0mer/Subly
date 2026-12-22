import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { z } from 'zod'
import zh from 'zod/v4/locales/zh-CN.js'
import tw from 'zod/v4/locales/zh-TW.js'
import en from 'zod/v4/locales/en.js'
import zhCN from './zh-CN.json'
import zhTW from './zh-TW.json'
import { interfaceLanguage, languages, toIntlLocale } from './languages'

i18n.on('languageChanged', (code) => {
  const locale = toIntlLocale(code)
  z.config({ 'zh-CN': zh, 'zh-TW': tw, en }[interfaceLanguage(code)]())
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale
    document.title = i18n.t('Subly · Subscription manager')
  }
})
void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    supportedLngs: Object.keys(languages),
    fallbackLng: 'zh-CN',
    load: 'currentOnly',
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: 'subly.language',
      caches: [],
      convertDetectedLanguage: interfaceLanguage,
    },
    resources: {
      'zh-CN': { translation: zhCN },
      'zh-TW': { translation: zhTW },
      en: { translation: Object.fromEntries(Object.keys(zhCN).map((key) => [key, key])) },
    },
    interpolation: { escapeValue: false },
    keySeparator: false,
    nsSeparator: false,
  })
export default i18n
