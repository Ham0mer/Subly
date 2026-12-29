import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import {
  edit,
  flash,
  invalidForm,
  reload,
  request,
  useLedger,
  useTask,
} from '../../../components/Ledger'
import { fieldError } from '../../../lib/field-error'
import { useSuggestedIcon } from '../IconPicker'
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
} from '../../../lib/ledger/model.ts'

function cycle(i: Fields) {
  if (i.unit === 'once') return 'once'
  if (i.unit === 'month' && [1, 3, 6, 12].includes(i.every)) return String(i.every)
  return 'custom'
}

const textFields = [
  'name',
  'host',
  'category',
  'provider',
  'region',
  'method',
  'spec',
  'ip',
  'url',
  'tags',
] as const
export type ItemTextField = (typeof textFields)[number]
const fieldNames = [
  ...textFields,
  'notes',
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
export function useItemForm(kind: Fields['kind'], item?: Item) {
  const { t } = useTranslation()
  const { today, data } = useLedger()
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
  const [period, setPeriod] = useState(() => cycle(v))
  const [rates, setRates] = useState<Prefs['rates']>({})
  const { busy, run } = useTask()
  const id = item?.id
  const history = useMemo(
    () => (id ? data.payments.filter((p) => p.itemId === id) : []),
    [data.payments, id],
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
  const supportsDetection = v.kind === 'cert' || v.kind === 'domain'
  const currentRate = rateFor(data.settings, v.currency, data.fx)
  const defaultOffsets = asset ? data.settings.assets : data.settings.subs

  function changeKind(kind: Fields['kind']) {
    const next = newItem(kind, today)
    reset(next)
    setPeriod(cycle(next))
    previousStart.current = ''
    setBackfill(true)
  }

  const save = async (values: Fields) => {
    if (suggestion.results.busy) return
    if (values.mode !== 'none' && !currentRate && rates[values.currency]) {
      await request('rates', 'PUT', { currency: values.currency, rate: rates[values.currency] })
      await reload()
    }
    const saved = await request<Item>(item ? 'items/' + item.id : 'items', item ? 'PUT' : 'POST', {
      ...values,
      logo: suggestion.match?.id ?? values.logo,
      ...(values.start && { backfill: backfill && missing > 0 }),
    })
    await reload()
    edit(supportsDetection && saved.host ? { type: 'detail', id: saved.id } : null)
    flash(item ? t('Changes saved') : t('Added') + ' ' + saved.name)
  }
  const submit = handleSubmit(
    (values) => run(() => save(values), fieldError(setError, fieldNames)),
    (e) => {
      if (fieldNames.some((name) => e[name])) return
      if (supportsDetection && !v.host && !v.expiry)
        return setError('host', { message: t('Enter a domain or an expiry date.') })
      if (v.mode === 'none' && !v.expiry)
        return setError('expiry', { message: t('Check the billing date or expiry date.') })
      if (v.mode !== 'none' && !v.due) return setError('due', { message: t('Choose a billing date') })
      invalidForm(e)
    },
  )

  const fields = {
    value: v,
    errors,
    update,
    period,
    setPeriod,
    rates,
    setRates,
    currentRate,
    editing: !!item,
    displayedDue,
    backfill,
    setBackfill,
    missing,
  }
  return {
    fields,
    asset,
    supportsDetection,
    defaultOffsets,
    changeKind,
    suggestion,
    submit,
    busy: busy || suggestion.results.busy,
  }
}
