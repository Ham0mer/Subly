import { useFormats } from '../../lib/format'
import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { Calendar as IslandCalendar, Card, type CalendarEvent } from 'animal-island-ui'
import { calendarMonth, addDays } from '../../lib/ledger/dates.ts'
import { events } from '../../lib/ledger/model.ts'
import { useLedger } from '../../components/Ledger'
import { EventList } from '../overview/EventList'

export function Calendar() {
  const { t } = useTranslation()
  const { today, data } = useLedger()
  const { money, month, locale } = useFormats()
  const [selected, select] = useState(today)
  const [panel, showMonth] = useState(today.slice(0, 7))
  // The island calendar always shows six full weeks, including adjacent months.
  const start = calendarMonth(panel + '-01').dates[0]
  const end = addDays(start, 41)
  const list = events(data.items, data.payments, start, end)
  const paid = data.payments.filter((p) => p.paid === selected)
  const active = list.filter((e) => e.date === selected)
  const count = active.length + paid.length
  return (
    <div className="renewals">
      <IslandCalendar
        className="renewal-month"
        lang={locale}
        data-today={today}
        aria-label={month(panel + '-01')}
        width="100%"
        value={selected}
        panelValue={panel}
        onPanelChange={(next) => {
          showMonth(next)
          select((day) => (day.startsWith(next) ? day : next + '-01'))
        }}
        onChange={select}
        showEventTime={false}
        events={[
          ...list.map<CalendarEvent>(({ date, item, kind }) => ({
            start: date,
            title: item.name,
            color: kind === 'expiry' ? 'coral' : 'amber',
          })),
          ...data.payments
            .filter((p) => p.paid >= start && p.paid <= end)
            .map<CalendarEvent>((p) => ({
              start: p.paid,
              title: t('Paid') + ' ' + p.name,
              color: 'green',
            })),
        ]}
      />
      <Card type="dashed" className="panel">
        <h2 aria-live="polite">
          {selected} · {t(count === 1 ? '{{count}} item' : '{{count}} items', { count })}
        </h2>
        {active.length > 0 && <EventList list={active} />}
        {paid.map((p) => (
          <p className="entry" key={p.id}>
            {t('Paid')} {p.name} · {money(p.amount, p.currency)}
          </p>
        ))}
        {!count && <p>{t('No renewals or expiries today')}</p>}
      </Card>
    </div>
  )
}
