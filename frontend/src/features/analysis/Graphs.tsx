import { Chart, type ChartTooltipContext } from 'animal-island-ui'
import { BarChartIcon, PieChartIcon } from 'naive-icons'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLedger, Select } from '../../components/Ledger'
import { useLabels } from '../../i18n/labels'
import { formatCompactNumber, formatNumber, useFormats } from '../../lib/format'
import { chartData } from './lib/chart-data'

function Reading({ context }: { context: ChartTooltipContext }) {
  const { t } = useTranslation()
  const { number } = useFormats()
  const { name, items, locked } = context
  const [point] = items
  if (!point) return null
  return (
    <div className="grid gap-1">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <strong>{name}</strong>
        {locked && <span>{t('Locked')}</span>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <b className="text-base">{point.formattedValue}</b>
        {point.percentage !== undefined && (
          <span>
            {t('Share')} {number(+point.percentage.toFixed(1))}%
          </span>
        )}
      </div>
      <span>
        {locked ? t('Select again or press Esc to unlock') : t('Select a point to lock its value')}
      </span>
    </div>
  )
}

const tooltip = { render: (context: ChartTooltipContext) => <Reading context={context} /> }

export default function Graphs({ year, month, paid }: { year: string; month?: string; paid: boolean }) {
  const { t } = useTranslation()
  const { money, locale, month: monthLabel } = useFormats()
  const { category } = useLabels()
  const { data } = useLedger()
  const [range, setRange] = useState('6')
  const { trend, groups, total } = useMemo(
    () => chartData(data, year, month, paid, Number(range), locale),
    [data, year, month, paid, range, locale],
  )
  const period = paid ? t('Paid this year') : t('Projected')
  const categoryPeriod = month ? t('This month') : period
  const trendTitle = t('Spending trend')
  const categoryTitle = t('By category')
  const spending = t('Spending')
  const trendSeries = useMemo(
    () => [
      {
        name: spending,
        data: trend.map(({ date, amount }) => ({ name: monthLabel(date + '-01'), value: amount })),
      },
    ],
    [trend, spending, monthLabel],
  )
  const categories = useMemo(() => trend.map((point) => point.month), [trend])
  const categorySeries = useMemo(
    () => [
      {
        name: categoryPeriod,
        data: groups.map(({ name, value }) => ({ name: category(name), value })),
      },
    ],
    [groups, category, categoryPeriod],
  )
  return (
    <div className="graphs">
      <Chart
        type="area"
        smooth
        aria-label={trendTitle}
        title={
          <div className="panel-head">
            <h2>
              <BarChartIcon size={25} />
              {trendTitle}
            </h2>
            {month && (
              <Select
                label={t('Date range')}
                value={range}
                onChange={setRange}
                options={{ 6: t('Last 6 months'), 12: t('Last 12 months') }}
              />
            )}
          </div>
        }
        series={trendSeries}
        categories={categories}
        height={232}
        min={0}
        max={trend.every((point) => !point.amount) ? 1 : undefined}
        legend={false}
        valueFormatter={(value, target) =>
          target === 'plot' ? formatCompactNumber(value, locale) : money(value)
        }
        tooltip={tooltip}
      />
      <Chart
        type="ring"
        aria-label={categoryTitle}
        title={
          <div className="panel-head">
            <h2>
              <PieChartIcon size={25} />
              {categoryTitle}
            </h2>
            <span className="text-sm font-semibold">{categoryPeriod}</span>
          </div>
        }
        series={categorySeries}
        height={206}
        tooltip={tooltip}
        valueFormatter={(value, target) => {
          const amount = money(value)
          if (target !== 'plot' || amount.length <= 11) return amount
          return formatNumber(value, locale, {
            style: 'currency',
            currency: 'CNY',
            notation: 'compact',
            maximumFractionDigits: 1,
          })
        }}
        emptyText={t('No spending data')}
        aria-description={t('Total by category') + ' ' + money(total)}
      />
    </div>
  )
}
