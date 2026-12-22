import { ExternalLinkIcon, RefreshIcon, ChevronRightIcon } from 'naive-icons'
import Decimal from 'decimal.js'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { VirtualList } from '../../components/VirtualList'
import { useFormats } from '../../lib/format'
import { useLabels } from '../../i18n/labels'
import { useTranslation } from 'react-i18next'
import { DomainPrices, showDomainStart } from './DomainFields'
import { StoreBadge } from './IconPicker'
import { useState } from 'react'
import { Button, Collapse } from 'animal-island-ui'
import {
  convert,
  rateFor,
  nextDue,
  recurringSubscription,
  expiry,
  local,
  events,
  addMonths,
  type Item,
} from '../../lib/ledger/model.ts'
import {
  Brand,
  edit,
  reload,
  useAppStore,
  useLedger,
  flash,
  request,
  useTask,
} from '../../components/Ledger'
export function Detail({ id, date }: { id: string; date?: string }) {
  const { t } = useTranslation()

  const { today, data } = useLedger()
  const { money } = useFormats()
  const { modes, statuses, category } = useLabels()
  const catalog = useAppStore((s) => s.icons.catalog)
  const { busy, run } = useTask()
  const [confirm, setConfirm] = useState(false)
  const i = data.items.find((it) => it.id === id)
  if (!i) return <p>{t('Item deleted')}</p>
  const next = nextDue(i, data.payments, today)
  const due = date || next
  const history = data.payments
    .filter((p) => p.itemId === id)
    .sort((a, b) => b.paid.localeCompare(a.paid))
  const bill = i.mode !== 'none'
  const subscription = i.kind === 'subscription'
  const totalCny = history.reduce((sum, p) => sum + Math.round(p.cny * 100), 0) / 100
  let spent = money(totalCny)
  if (history.length && i.currency !== 'CNY' && history.every((p) => p.currency === i.currency)) {
    const total = history.reduce((sum, p) => sum.plus(p.amount), new Decimal(0)).toNumber()
    spent = money(total, i.currency) + ' ≈ ' + spent
  }
  const rate = rateFor(data.settings, i.currency, data.fx)
  const options =
    bill && i.status === 'active'
      ? events([i], data.payments, addMonths(today, -12), addMonths(today, 1), true)
          .filter((e) => e.kind !== 'expiry')
          .map((e) => e.date)
      : []
  function cycleLabel() {
    if (!i || i.unit === 'once') return t('One time')
    if (i.unit === 'day')
      return i.every === 1 ? t('Every day') : t('Every {{count}} days', { count: i.every })
    return i.every === 1 ? t('Every month') : t('Every {{count}} months', { count: i.every })
  }
  let dateTitle = t('Renewal date')
  if (i.trial) dateTitle = t('Trial end')
  else if (recurringSubscription(i) && due === next) dateTitle = t('Next renewal')
  else if (i.unit === 'once') dateTitle = t('Billing date')
  const info = [
    [t('Category'), category(i.category)],
    [t('Cost in CNY'), bill && i.currency !== 'CNY' && rate ? money(convert(i.amount, rate)) : ''],
    [t('Renewal method'), modes[i.mode]],
    [t('Billing cycle'), bill ? cycleLabel() : ''],
    [t('Start date'), i.start],
    [dateTitle, due],
    [t('Total spent'), subscription ? spent : ''],
    [
      t('Registration date'),
      i.kind === 'domain' && i.host
        ? i.registered || (i.checked ? t('Not found') : t('Pending check'))
        : '',
    ],
    [t('Expires on'), expiry(i)],
    [t('Detected expiry'), i.detected !== expiry(i) ? i.detected : ''],
    [i.kind === 'domain' ? t('Source') : t('Issuer or source'), i.issuer],
    [t('Last checked'), i.checked && local(new Date(i.checked), data.settings.timezone).date],
    [t('Hostname'), i.host],
    [i.kind === 'domain' ? t('Registrar') : t('Provider'), i.provider || i.registrar],
    [t('Region'), i.region],
    ['IP', i.ip],
    [t('Configuration'), i.spec],
    [t('Payment method'), i.method],
    [t('Tags'), i.tags],
    [t('Notes'), i.notes],
    [
      t('Reminders'),
      ((s: number[]) => (s.length ? t('{{days}} days in advance', { days: s.join(', ') }) : t('Off')))(
        i.offsets ?? (i.kind === 'subscription' ? data.settings.subs : data.settings.assets),
      ),
    ],
  ]
  return (
    <div className="details text-[var(--muted)]" ref={i.kind === 'domain' ? showDomainStart : undefined}>
      <div className="entry">
        <Brand {...i} />
        <span className="grow">
          <strong>{i.name}</strong>
          <small>{statuses[i.status]}</small>
        </span>
        {bill && <b>{money(i.amount, i.currency)}</b>}
      </div>
      <div className="actions">
        {bill && i.status === 'active' && due && (
          <Button type="primary" onClick={() => edit({ type: 'pay', item: i, date: due })}>
            {t('Confirm payment')}{' '}
          </Button>
        )}
        <Button onClick={() => edit({ type: 'form', item: i, kind: i.kind })}>{t('Edit')}</Button>
        <StoreBadge id={catalog.resolve(i)} />
        {i.url && (
          <a target="_blank" rel="noreferrer" href={i.url}>
            {t('Manage service')} <ExternalLinkIcon size={15} />
          </a>
        )}
      </div>
      {i.kind === 'domain' && i.host && <DomainPrices item={i} />}
      <dl>
        {info.map(([k, v]) =>
          v ? (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ) : null,
        )}
      </dl>
      {i.error && (
        <p className="warning">
          {i.error}
          {t('. Previous expiry retained.')}
        </p>
      )}
      {i.host && (
        <Button
          icon={<RefreshIcon size={16} />}
          disabled={busy}
          loading={busy}
          onClick={() =>
            run(async () => {
              const updated = await request<Item>('items/' + id + '/check', 'POST')
              await reload()
              if (!updated.error)
                flash(updated.kind === 'domain' ? t('Domain details updated') : t('Expiry updated'))
            })
          }
        >
          {t('Check now')}{' '}
        </Button>
      )}
      {options.some((d) => d < today) && (
        <Collapse
          question={t('Record past payments')}
          answer={options
            .filter((d) => d < today)
            .reverse()
            .map((d) => (
              <Button
                block
                type="text"
                className="row-action"
                key={d}
                onClick={() => edit({ type: 'pay', item: i, date: d })}
              >
                <span className="entry">
                  {d}
                  <ChevronRightIcon size={18} />
                </span>
              </Button>
            ))}
        />
      )}
      <h3>{t('Payment history')}</h3>
      <VirtualList rows={history}>
        {(p) => (
          <Button
            block
            type="text"
            className="row-action"
            key={p.id}
            onClick={() => edit({ type: 'pay', payment: p, date: p.due })}
          >
            <span className="entry">
              <span>
                {p.paid}
                {p.backfilled && <small>{t('Automatically recorded')}</small>}
              </span>
              <b>{money(p.amount, p.currency)}</b>
              <ChevronRightIcon size={18} />
            </span>
          </Button>
        )}
      </VirtualList>
      {!history.length && <p>{t('No payments recorded')}</p>}
      <Button danger type="text" disabled={busy} onClick={() => setConfirm(true)}>
        {t('Delete item')}
      </Button>
      <ConfirmDialog
        open={confirm}
        title={t('Delete item')}
        busy={busy}
        message={t('This item cannot be restored. Its payments will remain in spending analysis.')}
        confirmLabel={t('Confirm deletion')}
        onCancel={() => setConfirm(false)}
        onConfirm={() =>
          void run(async () => {
            await request('items/' + id, 'DELETE')
            await reload()
            edit(null)
          })
        }
      />
    </div>
  )
}
