import { useTranslation } from 'react-i18next'
import { interfaceLanguage, languages } from '../i18n/languages'
import { usePreferences } from '../stores/preferences'
import { Select } from './Ledger'

export function LanguageSelect() {
  const { t, i18n } = useTranslation()
  const setLanguage = usePreferences((s) => s.setLanguage)
  return (
    <Select
      label={t('Language')}
      value={interfaceLanguage(i18n.resolvedLanguage || i18n.language)}
      options={languages}
      onChange={(v) => setLanguage(interfaceLanguage(v))}
    />
  )
}
