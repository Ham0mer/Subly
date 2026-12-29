import { useFormats } from '../../lib/format'
import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Button, NoData, Card } from 'animal-island-ui'
import { LeafIcon } from 'naive-icons'
import { events, report, addDays, nextDue, paidPeriods } from '../../lib/ledger/model.ts'
import { useLedger, Select, Add } from '../../components/Ledger'
import { Stats } from '../../components/Stats'
import { Graphs, sum } from './Summary'
import { EventList } from './EventList'
export function Overview() {
  const { t } = useTranslation()

  const { data, today } = useLedger()
  const { money } = useFormats()
  const navigate = useNavigate()
  const [period, set] = useState('30')
  const [more, toggle] = useState(false)
  const year = today.slice(0, 4)
  const rows = report(data, year)
  const month = rows.filter((r) => r.date.startsWith(today.slice(0, 7)))
  const paid = paidPeriods(data.payments)
  const list = events(data.items, paid, today, addDays(today, Number(period)), true)
  const count = data.items.filter(
    (i) =>
      i.status === 'active' &&
      i.kind === 'subscription' &&
      (i.unit !== 'once' || !!nextDue(i, paid, today)),
  ).length
  return (
    <>
      <Stats
        labels={[t('This month'), t('This year'), t('Active plans'), t('Due soon')]}
        values={[money(sum(month)), money(sum(rows)), count, list.filter((e) => e.date >= today).length]}
      />
      <Card type="dashed" className="panel">
        <div className="panel-head">
          <h2>
            <LeafIcon size={26} />
            {t('Upcoming')}{' '}
          </h2>
          <div className="actions">
            {list.length > 5 && (
              <Button
                type="text"
                size="small"
                aria-expanded={more}
                className="more"
                onClick={() => toggle(!more)}
              >
                {more ? t('Collapse') : t('Show all ({{count}})', { count: list.length })}
              </Button>
            )}
            <Select
              label={t('Time range')}
              options={{ '7': t('Next 7 days'), '30': t('Next 30 days'), '90': t('Next 90 days') }}
              value={period}
              onChange={(v) => {
                set(v)
                toggle(false)
              }}
            />
          </div>
        </div>
        {list.length ? (
          <EventList list={more ? list : list.slice(0, 5)} />
        ) : (
          <NoData
            title={
              data.items.length ? t('No renewals in this period') : t('Add your first subscription')
            }
            description={
              data.items.length
                ? t('Check other months in the calendar.')
                : t('Add subscriptions, domains or servers for advance reminders.')
            }
            extra={
              data.items.length ? (
                <Button onClick={() => navigate({ to: '/calendar' })}>{t('View calendar')}</Button>
              ) : (
                <Add />
              )
            }
          />
        )}
      </Card>
      <Graphs year={year} month={today.slice(0, 7)} paid={false} />
    </>
  )
}
