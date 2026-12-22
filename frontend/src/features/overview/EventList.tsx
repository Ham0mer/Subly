import { ChevronRightIcon, EllipsisIcon } from 'naive-icons'
import { useFormats } from '../../lib/format'
import { useLabels } from '../../i18n/labels'
import { useTranslation } from 'react-i18next'
import { Tag, Button } from 'animal-island-ui'
import { type Event, type Item } from '../../lib/ledger/model.ts'
import { Brand, When, edit } from '../../components/Ledger'
function color(i: Item) {
  if (i.kind === 'server') return 'app-green'
  if (i.kind === 'domain') return 'app-blue'
  if (i.kind === 'cert') return 'purple'
  return i.category.includes('影音') ? 'app-pink' : 'app-teal'
}
export function EventList({ list }: { list: Event[] }) {
  const { t } = useTranslation()

  const { money, weekday } = useFormats()
  const { category } = useLabels()
  const eventNames = { expiry: t('Expiry'), trial: t('Trial end'), bill: '' }
  return (
    <div className="records">
      <div className="record tablehead">
        <span>{t('Service')}</span>
        <span>{t('Category')}</span>
        <span>{t('Renewal / expiry')}</span>
        <span>{t('Reminder')}</span>
        <span>{t('Amount')}</span>
      </div>
      {list.map((e) => {
        const { item, date, kind } = e
        return (
          <Button
            block
            type="text"
            className="row-action"
            key={[item.id, date, kind].join()}
            onClick={() =>
              edit({ type: 'detail', id: item.id, date: kind === 'expiry' ? undefined : date })
            }
          >
            <span className="record">
              <Brand {...item} />
              <strong>{item.name}</strong>
              <span className="category">
                <Tag color={color(item)} size="small">
                  {category(item.category)}
                </Tag>
              </span>
              <span className="due">
                <span className="year">{date.slice(0, 5)}</span>
                {date.slice(5)} <small>{eventNames[kind] || weekday(date)}</small>
              </span>
              <When date={date} />
              <b>{kind === 'expiry' ? t('Expiry only') : money(item.amount, item.currency)}</b>
              <EllipsisIcon size={20} />
              <ChevronRightIcon className="mobile-chevron" size={16} />
            </span>
          </Button>
        )
      })}
    </div>
  )
}
