import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { toIntlLocale } from './languages'
import { currencies } from '../lib/ledger/currencies'

export function useCurrencyNames() {
  const { i18n } = useTranslation()
  const locale = toIntlLocale(i18n.resolvedLanguage || i18n.language)
  return useMemo(() => {
    const displayNames = new Intl.DisplayNames(locale, { type: 'currency' })
    return Object.fromEntries(currencies.map((code) => [code, displayNames.of(code) ?? code]))
  }, [locale])
}

export function useLabels() {
  const { t } = useTranslation()
  return useMemo(() => {
    const known: Record<string, string> = {
      'AI 工具': t('AI tools'),
      影音娱乐: t('Entertainment'),
      云存储: t('Cloud storage'),
      开发工具: t('Developer tools'),
      效率办公: t('Productivity'),
      域名: t('Domain'),
      服务器: t('Server'),
      'SSL 证书': t('SSL certificate'),
      其他: t('Other'),
    }
    return {
      kinds: {
        subscription: t('Subscription'),
        domain: t('Domain'),
        cert: t('SSL certificate'),
        server: t('Server'),
      },
      modes: { auto: t('Auto-renew'), manual: t('Manual renewal'), none: t('Track expiry only') },
      statuses: { active: t('Active'), paused: t('Paused'), cancelled: t('Cancelled') },
      stores: {
        cn: t('Mainland China'),
        us: t('United States'),
        hk: t('Hong Kong'),
        tw: t('Taiwan'),
        jp: t('Japan'),
        sg: t('Singapore'),
        gb: t('United Kingdom'),
      },
      category: (name: string) => (Object.hasOwn(known, name) ? known[name] : name),
    }
  }, [t])
}
