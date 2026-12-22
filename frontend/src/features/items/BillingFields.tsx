import Decimal from 'decimal.js'
import { useTranslation } from 'react-i18next'
import { Input, Switch, Card } from 'animal-island-ui'
import type { FieldErrors } from 'react-hook-form'
import {
  currencies,
  currencyDigits,
  convert,
  recurringSubscription,
  type Input as Fields,
  type Settings,
} from '../../lib/ledger/model.ts'
import { useFormats } from '../../lib/format'
import { useCurrencyNames } from '../../i18n/labels'
import { Field, Select, RateSource, useLedger } from '../../components/Ledger'
import { DateField } from '../../components/DateField'
import { localMessage } from '../../lib/errors'
const periods = {
  1: 'Monthly',
  3: 'Quarterly',
  6: 'Every six months',
  12: 'Yearly',
  once: 'One time',
  custom: 'Custom',
}
export function cycle(i: Fields) {
  if (i.unit === 'once') return 'once'
  if (i.unit === 'month' && [1, 3, 6, 12].includes(i.every)) return String(i.every)
  return 'custom'
}

type Props = {
  value: Fields
  errors: FieldErrors<Fields>
  update: (values: Partial<Fields>) => void
  period: string
  setPeriod: (value: string) => void
  rates: Settings['rates']
  setRates: (rates: Settings['rates']) => void
  currentRate?: number
  editing: boolean
  displayedDue: string
  missing: number
  backfill: boolean
  setBackfill: (value: boolean) => void
}
export function BillingFields(props: Props) {
  const { t } = useTranslation()
  const { data } = useLedger()
  const { money, formatRate, number } = useFormats()
  const currencyNames = useCurrencyNames()
  const v = props.value
  const rate = props.currentRate || props.rates[v.currency]
  const recurring = recurringSubscription(v)
  let billTitle = t('Next renewal')
  if (v.trial) billTitle = t('Trial ends')
  else if (v.unit === 'once') billTitle = t('Billing date')
  else if (!recurring && props.editing) billTitle = t('Billing start')
  const total = (amount: number) => new Decimal(amount).times(props.missing).toNumber()
  return (
    <>
      <Field error={props.errors.amount?.message} title={t('Original amount')}>
        <Input
          type="number"
          required
          min={0}
          step={10 ** -currencyDigits(v.currency)}
          value={Number.isFinite(v.amount) ? v.amount : ''}
          placeholder={t('Enter 0 for free items')}
          onChange={(e) => props.update({ amount: e.target.value === '' ? NaN : +e.target.value })}
        />
      </Field>
      <Field title={t('Currency')}>
        <Select
          searchable
          label={t('Currency')}
          options={Object.fromEntries(currencies.map((c) => [c, c + ' · ' + currencyNames[c]]))}
          value={v.currency}
          onChange={(currency) => props.update({ currency: currency as Fields['currency'] })}
        />
      </Field>
      {!props.currentRate && (
        <Field title={t('CNY per {{currency}} · saves the default rate', { currency: v.currency })} wide>
          <Input
            key={v.currency}
            required
            type="number"
            min="0.00000001"
            max="100000"
            step="any"
            placeholder={t('Enter exchange rate')}
            defaultValue={props.rates[v.currency]}
            onChange={(e) => props.setRates({ ...props.rates, [v.currency]: +e.target.value })}
          />
        </Field>
      )}
      {v.currency !== 'CNY' && rate && Number.isFinite(v.amount) && v.amount >= 0 ? (
        <Card pattern="app-teal" className="full conversion">
          {t('Estimated cost')} <strong>{money(convert(v.amount, rate))}</strong> · 1 {v.currency} ≈{' '}
          {formatRate(rate)} CNY
          {!data.settings.rates[v.currency] && props.currentRate && (
            <>
              {' '}
              · <RateSource />
            </>
          )}
        </Card>
      ) : null}
      <Field title={t('Billing cycle')} wide={recurring}>
        <Select
          label={t('Billing cycle')}
          value={props.period}
          options={Object.fromEntries(Object.entries(periods).map(([value, key]) => [value, t(key)]))}
          onChange={(value) => {
            props.setPeriod(value)
            props.update({ unit: value === 'once' ? 'once' : 'month', every: Number(value) || 1 })
          }}
        />
      </Field>
      {props.period === 'custom' && (
        <>
          <Field error={props.errors.every?.message} title={t('Repeat every')}>
            <Input
              required
              type="number"
              min={1}
              max={365}
              value={v.every || ''}
              onChange={(e) => props.update({ every: +e.target.value })}
            />
          </Field>
          <Field title={t('Cycle unit')}>
            <Select
              label={t('Cycle unit')}
              value={v.unit}
              options={{ day: t('days'), month: t('months') }}
              onChange={(unit) => props.update({ unit: unit as Fields['unit'] })}
            />
          </Field>
        </>
      )}
      {recurring && (
        <DateField
          title={t('Start date')}
          value={v.start || ''}
          optional
          error={localMessage(props.errors.start?.message || '')}
          onChange={(start) => props.update({ start })}
        />
      )}
      <DateField
        title={billTitle}
        value={props.displayedDue}
        error={localMessage(props.errors.due?.message || '')}
        onChange={(due) => props.update({ due })}
      />
      {recurring && !v.start && (
        <p className="full text-sm">
          {t('Choose a start date to calculate renewals and past spending.')}
        </p>
      )}
      {props.missing > 0 && (
        <Card pattern="app-teal" className="full conversion grid gap-2">
          <div role="status" aria-live="polite">
            {t('Spending preview')} ·{' '}
            {t('{{periods}} × {{price}}', {
              periods: number(props.missing),
              price: money(v.amount, v.currency),
            })}{' '}
            = <strong>{money(total(v.amount), v.currency)}</strong>
            {v.currency !== 'CNY' && !!rate && <> ≈ {money(total(convert(v.amount, rate)))}</>}
          </div>
          <div className="switch">
            <Switch
              aria-label={t('Record past billing periods as paid')}
              checked={props.backfill}
              onChange={props.setBackfill}
            />
            <span>{t('Record past billing periods as paid')}</span>
          </div>
          <p>
            {props.backfill
              ? t('Saving adds these payments to spending analysis at the current price and rate.')
              : t('No payments will be added when you save.')}
          </p>
        </Card>
      )}
    </>
  )
}
