import { fieldError } from '../../lib/field-error'
import { BillingFields, cycle } from './BillingFields'
import { useLabels } from '../../i18n/labels'
import { useTranslation } from 'react-i18next'
import { DomainFields, showDomainStart } from './DomainFields'
import { DateField } from '../../components/DateField'
import { IconPicker, useSuggestedIcon } from './IconPicker'
import { useMemo, useRef, useState } from 'react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Button, Input, Switch } from 'animal-island-ui'
import {
  blank,
  pastPeriodCount,
  itemSchema,
  nextDue,
  rateFor,
  recurringSubscription,
  renewalFromStart,
  type Settings as Prefs,
  type Item,
  type Input as Fields,
} from '../../lib/ledger/model.ts'
import {
  Select,
  Field,
  TextArea,
  Brand,
  templates,
  edit,
  reload,
  useLedger,
  OffsetInput,
  flash,
  invalidForm,
  request,
  useTask,
} from '../../components/Ledger'
const fieldNames = [
  'name',
  'host',
  'category',
  'provider',
  'region',
  'method',
  'spec',
  'ip',
  'url',
  'notes',
  'tags',
  'amount',
  'every',
  'start',
  'due',
  'expiry',
  'offsets',
] as const
function newItem(kind: Fields['kind'], today: string) {
  const values = blank(kind, today)
  if (kind === 'subscription') {
    values.start = today
    values.due = renewalFromStart(values, today)
  }
  return values
}
export function ItemForm({ item, kind }: { item?: Item; kind: Fields['kind'] }) {
  const { t } = useTranslation()

  const { today, data } = useLedger()
  const { modes, statuses, kinds, category: displayCategory } = useLabels()
  const {
    watch,
    handleSubmit,
    setValues,
    reset,
    clearErrors,
    setError,
    formState: { errors },
  } = useForm<Fields>({
    defaultValues: item || newItem(kind, today),
    resolver: zodResolver(itemSchema),
  })
  const v = watch()
  const suggestion = useSuggestedIcon(v, !!item)
  const [period, setPeriod] = useState(cycle(v))
  const [rates, setRates] = useState<Prefs['rates']>({})
  const { busy, run } = useTask()
  const history = useMemo(
    () => data.payments.filter((p) => p.itemId === item?.id),
    [data.payments, item?.id],
  )
  const [backfill, setBackfill] = useState(!item?.start && !history.length)
  const missing = pastPeriodCount(v, today, history)
  const previousStart = useRef('')
  function update(change: Partial<Fields>) {
    if ('due' in change) clearErrors('due')
    if ('start' in change || 'unit' in change || 'every' in change || 'trial' in change) {
      clearErrors(['start', 'due'])
      const next = { ...v, ...change }
      if (recurringSubscription(next)) {
        if (!recurringSubscription(v)) change.start = previousStart.current
        change.due = renewalFromStart({ ...v, ...change }, today)
      } else if (v.start) {
        previousStart.current = v.start
        if (next.unit === 'once') change.due = v.start
        change.start = ''
      }
    }
    setValues(change, { shouldDirty: true })
  }
  // Show the outstanding date without silently moving the stored schedule on an unrelated edit.
  let displayedDue = v.due
  if (item && recurringSubscription(v) && item.due === v.due)
    displayedDue = nextDue(item, history, today) || v.due
  const asset = v.kind !== 'subscription'
  const check = v.kind === 'cert' || v.kind === 'domain'
  const currentRate = rateFor(data.settings, v.currency, data.fx)
  const groups = asset ? data.settings.assets : data.settings.subs
  const text = (
    key:
      | 'name'
      | 'category'
      | 'url'
      | 'tags'
      | 'method'
      | 'provider'
      | 'host'
      | 'region'
      | 'spec'
      | 'ip',
    title: string,
    placeholder = '',
    wide = false,
  ) => (
    <Field title={title} wide={wide} error={errors[key]?.message}>
      <Input
        aria-invalid={!!errors[key]}
        required={key === 'name' || key === 'category'}
        type={key === 'url' ? 'url' : 'text'}
        placeholder={placeholder}
        value={key === 'category' ? displayCategory(v.category) : v[key]}
        onChange={(e) => update({ [key]: e.target.value })}
      />
    </Field>
  )
  const save = async (values: Fields) => {
    if (suggestion.results.busy) return
    if (v.mode !== 'none' && !v.due) throw new Error(t('Choose a billing date'))
    if (v.mode !== 'none' && !currentRate && rates[v.currency]) {
      await request('rates', 'PUT', { currency: v.currency, rate: rates[v.currency] })
      await reload()
    }
    const saved = await request<Item>(item ? 'items/' + item.id : 'items', item ? 'PUT' : 'POST', {
      ...values,
      logo: suggestion.match?.id ?? values.logo,
      ...(values.start && { backfill: backfill && missing > 0 }),
    })
    await reload()
    edit(check && saved.host ? { type: 'detail', id: saved.id } : null)
    flash(item ? t('Changes saved') : t('Added') + ' ' + saved.name)
  }
  return (
    <form
      ref={v.kind === 'domain' ? showDomainStart : undefined}
      className="fields"
      onSubmit={handleSubmit(
        (values) => run(() => save(values), fieldError(setError, fieldNames)),
        (e) => {
          if (fieldNames.some((name) => e[name])) return
          if (check && !v.host && !v.expiry)
            return setError('host', { message: t('Enter a domain or an expiry date.') })
          if (v.mode === 'none' && !v.expiry)
            return setError('expiry', { message: t('Check the billing date or expiry date.') })
          if (v.mode !== 'none' && !v.due)
            return setError('due', { message: t('Choose a billing date') })
          invalidForm(e)
        },
      )}
    >
      {!item && (
        <Field title={t('Item type')} wide>
          <Select
            label={t('Item type')}
            options={kinds}
            value={v.kind}
            onChange={(value) => {
              const next = newItem(value as Fields['kind'], today)
              reset(next)
              setPeriod(cycle(next))
              previousStart.current = ''
              setBackfill(true)
            }}
          />
        </Field>
      )}
      {!item && !asset && (
        <div className="full">
          <div className="templates">
            {templates.map(([name, category, url]) => (
              <Button
                type={v.name === name && !v.logo ? 'primary' : 'default'}
                key={name}
                aria-pressed={v.name === name && !v.logo}
                title={name}
                aria-label={t('Use template') + ' ' + name}
                onClick={() => update({ name, category, url, logo: '' })}
              >
                <Brand kind="subscription" logo={name} />
              </Button>
            ))}
          </div>
          <p>{t('Choose a template to fill in the name, category and website.')}</p>
        </div>
      )}
      {text('name', t('Name'), asset ? t('e.g. Personal blog') : t('e.g. ChatGPT Plus'))}
      {text('category', t('Category'))}
      {check &&
        text(
          'host',
          v.kind === 'cert' ? t('Public HTTPS host on port 443') : t('Registered domain'),
          'example.com',
          true,
        )}
      {v.kind === 'domain' ? (
        <DomainFields v={v} item={item} update={update} error={errors.provider?.message} />
      ) : (
        asset && text('provider', t('Provider'))
      )}
      <IconPicker key={v.kind} v={v} update={update} existing={!!item} suggestion={suggestion} />
      {v.kind === 'server' && (
        <>
          {text('region', t('Region'))}
          {text('ip', t('IP address'))}
          {text('spec', t('Configuration'))}
        </>
      )}
      {asset && (
        <DateField
          title={t('Manual expiry date')}
          optional
          error={errors.expiry?.message}
          value={v.expiry}
          onChange={(expiry) => update({ expiry, locked: !!expiry && v.locked })}
        />
      )}
      {check && v.expiry && (
        <div className="full switch">
          <Switch
            aria-label={t('Lock manual expiry date')}
            checked={v.locked}
            onChange={(locked) => update({ locked })}
          />
          {t('Use manual expiry and keep the detected date for reference')}{' '}
        </div>
      )}
      <Field title={t('Renewal method')}>
        <Select
          label={t('Renewal method')}
          value={v.mode}
          options={asset ? modes : { auto: modes.auto, manual: modes.manual }}
          onChange={(mode) => update({ mode: mode as Fields['mode'] })}
        />
      </Field>
      <Field title={t('Status')}>
        <Select
          label={t('Status')}
          value={v.status}
          options={statuses}
          onChange={(status) => update({ status: status as Fields['status'] })}
        />
      </Field>
      {v.mode !== 'none' && (
        <>
          <BillingFields
            value={v}
            errors={errors}
            period={period}
            setPeriod={setPeriod}
            rates={rates}
            setRates={setRates}
            currentRate={currentRate}
            editing={!!item}
            displayedDue={displayedDue}
            backfill={backfill}
            setBackfill={setBackfill}
            missing={missing}
            update={update}
          />
          {text('method', t('Payment method'), t('Name only, e.g. Alipay'), true)}
          {!asset && (
            <div className="full switch">
              <Switch
                aria-label={t('Free trial')}
                checked={v.trial}
                onChange={(trial) => update({ trial })}
              />
              {t('Free trial ends on the first billing date')}{' '}
            </div>
          )}
        </>
      )}
      {text('url', t('Management link'), 'https://…', true)}
      {text('tags', t('Tags'), t('Separate with commas'), true)}
      <Field error={errors.notes?.message} title={t('Notes')} wide>
        <TextArea rows={2} value={v.notes} onChange={(e) => update({ notes: e.target.value })} />
      </Field>
      <div className="full switch">
        <Switch
          aria-label={t('Custom reminders')}
          checked={v.offsets !== null}
          onChange={(checked) => update({ offsets: checked ? groups : null })}
        />
        {t('Custom reminders · default lead time')}{' '}
        {groups.length ? t('{{days}} days', { days: groups.join(', ') }) : t('None')}{' '}
      </div>
      {v.offsets !== null && (
        <Field
          error={
            errors.offsets &&
            t(
              'Enter 0–365 days separated by commas. Use 0 for the due date or leave blank to disable reminders.',
            )
          }
          title={t('Days in advance, separated by commas. Leave blank to disable reminders.')}
          wide
        >
          <OffsetInput value={v.offsets} onChange={(offsets) => update({ offsets })} />
        </Field>
      )}
      <Button
        className="full"
        htmlType="submit"
        type="primary"
        loading={busy || suggestion.results.busy}
        disabled={busy || suggestion.results.busy}
      >
        {item ? t('Save changes') : t('Add item')}
      </Button>
    </form>
  )
}
