import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Input } from 'animal-island-ui'
import { Field, Select, useLedger } from '../../components/Ledger'
import { useCurrencyNames } from '../../i18n/labels'
import { useFormats } from '../../lib/format'
import { convert, currencies, mainCurrencies, rateFor, type Settings } from '../../lib/ledger/model.ts'
import { RateSync } from './RateSync'

const fixed = new Set<string>(mainCurrencies)
export function CurrencyRates({
  settings,
  patch,
}: {
  settings: Settings
  patch: (next: Partial<Settings>) => void
}) {
  const { t } = useTranslation()
  const { formatRate, money } = useFormats()
  const currencyNames = useCurrencyNames()
  const {
    data: { items, fx, settings: saved },
  } = useLedger()
  const [code, select] = useState('USD')
  const [amount, setAmount] = useState('1')
  const used = new Set(items.filter((item) => item.amount > 0).map((item) => item.currency))
  const tracked = [
    ...new Set([...(settings.tracked ?? []), ...Object.keys(settings.rates), ...used]),
  ].filter((c) => !fixed.has(c))
  const rate = rateFor(settings, code, fx)
  const included = fixed.has(code) || tracked.includes(code)
  const options = Object.fromEntries(
    currencies.filter((c) => c !== 'CNY').map((c) => [c, c + ' · ' + currencyNames[c]]),
  )
  function manual(c: string, value: string) {
    const rates = { ...settings.rates }
    if (value) rates[c] = Number(value)
    else delete rates[c]
    patch({ rates, tracked })
  }
  function rateField(c: string) {
    const automatic = fx?.rates[c]
    const fresh = fx?.configured && !fx.error && !fx.retained?.includes(c)
    let source = fresh ? t('Automatic') : t('Cached')
    if (settings.rates[c]) source = t('Manual override')
    else if (!automatic) source = t('Not set')
    return (
      <div className="min-w-0 grid content-start gap-1" key={c}>
        <Field title={c + ' · ' + currencyNames[c]}>
          <Input
            type="number"
            min="0.000000000001"
            max="100000"
            step="any"
            aria-label={t('{{currency}} manual rate', { currency: c })}
            placeholder={automatic ? formatRate(automatic) : t('Not set')}
            defaultValue={settings.rates[c]}
            onChange={(e) => manual(c, e.target.value)}
          />
          <small>{source}</small>
        </Field>
        {!fixed.has(c) && !used.has(c) && (
          <Button
            size="small"
            type="text"
            aria-label={t('Remove {{currency}}', { currency: c })}
            onClick={() => {
              const rates = { ...settings.rates }
              delete rates[c]
              patch({ tracked: tracked.filter((k) => k !== c), rates })
            }}
          >
            {t('Remove')}
          </Button>
        )}
      </div>
    )
  }
  return (
    <>
      <RateSync />
      <p className="full">
        {t(
          'CNY per unit of foreign currency. Manual rates take priority. Clear and save to restore automatic rates. Past payments stay unchanged.',
        )}
      </p>
      <Field title={t('Currency')}>
        <Select searchable label={t('Currency')} options={options} value={code} onChange={select} />
      </Field>
      <Field title={t('Amount to convert')}>
        <Input
          type="number"
          min={0}
          step="any"
          max={1e9}
          value={amount}
          aria-label={t('Amount to convert')}
          onChange={(e) => setAmount(e.target.value)}
        />
      </Field>
      <div className="full actions flex-wrap">
        <strong aria-live="polite">
          {rate && amount && +amount >= 0 && Number.isFinite(+amount)
            ? t('Equivalent to') + ' ' + money(convert(+amount, rate))
            : t('No rate available')}
        </strong>
        {!included && (
          <Button size="small" onClick={() => patch({ tracked: [...tracked, code] })}>
            {t('Add {{currency}}', { currency: code })}
          </Button>
        )}
      </div>
      {tracked.some((c) => !saved.tracked?.includes(c) && !settings.rates[c] && !fx?.rates[c]) && (
        <p className="full">
          {fx?.configured
            ? t('Save settings, then update rates. Use a manual rate if the provider has no quote.')
            : t('Enter a manual rate or configure automatic rates.')}
        </p>
      )}
      <div className="rates full">
        {[...tracked, ...mainCurrencies.filter((c) => c !== 'CNY')].map(rateField)}
      </div>
    </>
  )
}
