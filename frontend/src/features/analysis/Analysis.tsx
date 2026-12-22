import { ChevronLeftIcon, ChevronRightIcon } from 'naive-icons'
import { useFormats } from '../../lib/format'
import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { VirtualList } from '../../components/VirtualList'
import { NoData, Button, Card } from 'animal-island-ui'
import { report, monthly } from '../../lib/ledger/model.ts'
import { edit, useLedger, Select, RateSource } from '../../components/Ledger'
import { Stats } from '../../components/Stats'
import { Graphs, sum } from '../overview/Summary'
export function Analysis() {
  const { t } = useTranslation()

  const { today, data } = useLedger()
  const { money, formatRate } = useFormats()
  const [year, set] = useState(today.slice(0, 4))
  const [paid, toggle] = useState(false)
  const rows = report(data, year)
  const payments = data.payments
    .filter((p) => p.paid.startsWith(year))
    .sort((a, b) => b.paid.localeCompare(a.paid))
  const monthlyTotal = data.items.reduce((v, i) => v + monthly(i, data.settings, data.fx), 0)
  return (
    <>
      <div className="panel-head">
        <div className="actions">
          <Button
            className="year-button"
            size="small"
            aria-label={t('Previous year')}
            onClick={() => set(String(+year - 1))}
          >
            <ChevronLeftIcon />
          </Button>
          <h2>{t('{{year}}', { year })}</h2>
          <Button
            className="year-button"
            size="small"
            aria-label={t('Next year')}
            onClick={() => set(String(+year + 1))}
          >
            <ChevronRightIcon />
          </Button>
        </div>
        <Select
          label={t('Spending view')}
          value={paid ? 'paid' : 'all'}
          onChange={(v) => toggle(v === 'paid')}
          options={{ all: t('Projected year'), paid: t('Payments only') }}
        />
      </div>
      <Stats
        labels={[t('Annual forecast'), t('Paid this year'), t('Monthly cost'), t('Payments')]}
        values={[
          money(sum(rows)),
          money(sum(rows.filter((r) => r.paid))),
          money(monthlyTotal),
          payments.length,
        ]}
      />
      <Graphs year={year} paid={paid} />
      <Card type="dashed" className="panel">
        <h2>{t('Payment history')}</h2>
        <p>
          {t('The forecast includes payments and unpaid plans. Monthly cost uses current active items.')}{' '}
          {payments.some((p) => p.automatic) && (
            <>
              {t('Rates from')} <RateSource />
            </>
          )}
        </p>
        <VirtualList rows={payments} key={year}>
          {(p) => (
            <Button
              block
              type="text"
              key={p.id}
              className="row-action"
              onClick={() => edit({ type: 'pay', payment: p, date: p.due })}
            >
              <span className="entry">
                <span className="grow">
                  {p.name}
                  <small>
                    {p.paid} {t('· Rate')} {formatRate(p.rate)}
                    {p.backfilled && ' · ' + t('Automatically recorded')}
                  </small>
                </span>
                <span>
                  {money(p.amount, p.currency)}
                  <small>{money(p.cny)}</small>
                </span>
                <ChevronRightIcon size={18} />
              </span>
            </Button>
          )}
        </VirtualList>
        {!payments.length && <NoData size="small" title={t('No payments this year')} />}
      </Card>
    </>
  )
}
