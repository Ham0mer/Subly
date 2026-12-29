import { fieldError } from '../../lib/field-error'
import { useFormats } from '../../lib/format'
import { useTranslation } from 'react-i18next'
import { DateField } from '../../components/DateField'
import { paymentSchema } from './lib/payment-schema'
import { zodResolver } from '@hookform/resolvers/zod'
import { Controller, useForm } from 'react-hook-form'
import { Button, Input } from 'animal-island-ui'
import { currencyDigits, convert, rateFor } from '../../lib/ledger/model.ts'
import type { PaymentTarget } from '../../stores/ledger.ts'
import {
  Field,
  RateSource,
  edit,
  reload,
  useLedger,
  flash,
  request,
  useTask,
} from '../../components/Ledger'
export function PaymentForm({ item, payment, date }: PaymentTarget) {
  const { today, data } = useLedger()
  const { t } = useTranslation()
  const { money, formatRate } = useFormats()
  const { currency, amount: originalAmount, name } = payment ?? item
  const due = payment ? payment.due : date
  const schema = paymentSchema(today, t('Payment date cannot be in the future'), currency)
  const {
    handleSubmit,
    control,
    watch,
    setError,
    formState: { errors },
  } = useForm({
    defaultValues: {
      amount: String(originalAmount),
      paid: payment?.paid || today,
    },
    resolver: zodResolver(schema),
  })
  const amount = watch('amount')
  const { busy, run } = useTask()
  const rate = payment?.rate || rateFor(data.settings, currency, data.fx)
  return (
    <form
      className="fields"
      onSubmit={handleSubmit(({ amount, paid }) =>
        run(
          async () => {
            await request(
              payment ? 'payments/' + payment.id : 'items/' + item.id + '/pay',
              payment ? 'PUT' : 'POST',
              { amount, paid, due },
            )
            await reload()
            edit(null)
            flash(t('Payment saved'))
          },
          fieldError(setError, ['amount', 'paid']),
        ),
      )}
    >
      <h3 className="full">
        {name} · {due} {t('billing cycle')}{' '}
      </h3>
      <Field error={errors.amount?.message} title={t('Amount paid ·') + ' ' + currency}>
        <Controller
          control={control}
          name="amount"
          render={({ field }) => (
            <Input
              {...field}
              aria-invalid={!!errors.amount}
              type="number"
              required
              min={0}
              step={10 ** -currencyDigits(currency)}
            />
          )}
        />
      </Field>
      <Controller
        name="paid"
        control={control}
        render={({ field }) => (
          <DateField
            error={errors.paid?.message}
            title={t('Payment date')}
            max={today}
            value={field.value}
            onChange={field.onChange}
          />
        )}
      />
      <p className="full">
        {currency !== 'CNY' && rate && amount && Number.isFinite(+amount) ? (
          <>
            {t('Equivalent to')} {money(convert(+amount, rate))} ·{' '}
            {payment ? t('Original payment rate') : t('Payment rate')} {formatRate(rate)}
            {(payment ? payment.automatic : !data.settings.rates[currency]) && <RateSource />}
          </>
        ) : null}
        {t('Only record payments you have already made to the provider.')}{' '}
      </p>
      <Button htmlType="submit" type="primary" className="full" loading={busy} disabled={busy}>
        {t('Save payment')}{' '}
      </Button>
    </form>
  )
}
