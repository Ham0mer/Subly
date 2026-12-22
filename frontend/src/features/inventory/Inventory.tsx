import { ChevronRightIcon, SearchIcon } from 'naive-icons'
import { useFormats } from '../../lib/format'
import { useLabels } from '../../i18n/labels'
import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { useInventory } from './hooks/useInventory'
import { VirtualList } from '../../components/VirtualList'
import { Input, NoData, Tag, Button, Card } from 'animal-island-ui'
import type { Item } from '../../lib/ledger/model.ts'
import { Brand, When, edit, useLedger, Select, Add } from '../../components/Ledger'
export function Inventory({ assets }: { assets: boolean }) {
  const { t } = useTranslation()

  const { data, today } = useLedger()
  const { money, locale } = useFormats()
  const { statuses, category } = useLabels()
  const [query, search] = useState('')
  const [filter, select] = useState('')
  const [status, change] = useState('')
  const [sort, order] = useState('date')
  const emptyTitle = assets ? t('Add a domain, certificate or server') : t('No subscriptions yet')
  function extra(i: Item) {
    if (i.kind === 'subscription') return i.tags || i.method
    return i.host === i.name ? i.provider : i.host || i.provider
  }
  function statusTag(item: Item, date: string) {
    if (item.status !== 'active') return <Tag>{statuses[item.status]}</Tag>
    if (item.error) return <Tag color="app-red">{t('Check failed')}</Tag>
    if (date) return <When date={date} />
    return <Tag>{t('Completed')}</Tag>
  }
  const { categories, rows } = useInventory(data, today, assets, query, filter, status, sort, locale)
  return (
    <Card type="dashed" className="panel">
      <div className="toolbar">
        <Input
          aria-label={t('Search')}
          prefix={<SearchIcon size={16} />}
          placeholder={t('Name, tag or note')}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <Select
          label={t('Category')}
          value={filter}
          onChange={select}
          options={{
            '': t('All categories'),
            ...Object.fromEntries(categories.map((c) => [c, category(c)])),
          }}
        />
        <Select
          label={t('Status')}
          value={status}
          onChange={change}
          options={{ '': t('All statuses'), ...statuses }}
        />
        <Select
          label={t('Sort')}
          value={sort}
          onChange={order}
          options={{ date: t('Due soonest'), cost: t('Highest monthly cost'), name: t('Name') }}
        />
      </div>
      <VirtualList rows={rows} key={JSON.stringify([query, filter, status, sort])}>
        {({ original: { i, date, bill, end } }) => (
          <Button
            block
            type="text"
            key={i.id}
            className="row-action"
            onClick={() => edit({ type: 'detail', id: i.id })}
          >
            <span className="entry inventory">
              <Brand {...i} />
              <span className="grow">
                <strong>{i.name}</strong>
                <small>
                  {[...new Set([category(i.category), extra(i)])].filter(Boolean).join(' · ')}
                </small>
              </span>
              <span>
                {i.mode === 'none' ? t('Tracking only') : money(i.amount, i.currency)}
                <small>
                  {bill && t('Renews') + ' ' + bill}
                  {end && (
                    <>
                      {bill && <br />}
                      {t('Expires')} {end}
                    </>
                  )}
                </small>
              </span>
              {statusTag(i, date)}
              <ChevronRightIcon size={18} />
            </span>
          </Button>
        )}
      </VirtualList>
      {!rows.length && (
        <NoData
          variant={categories.length ? 'search' : 'default'}
          title={categories.length ? t('No matching items') : emptyTitle}
          extra={<Add kind={assets ? 'domain' : 'subscription'} />}
        />
      )}
    </Card>
  )
}
