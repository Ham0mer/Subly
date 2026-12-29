import { useMemo } from 'react'
import {
  tableFeatures,
  columnFilteringFeature,
  rowSortingFeature,
  createFilteredRowModel,
  createSortedRowModel,
  createColumnHelper,
  useTable,
} from '@tanstack/react-table'
import { expiry, nextDue, monthly, paidPeriods, type State } from '../../../lib/ledger/model.ts'

const features = tableFeatures({
  columnFilteringFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
})

export function inventoryRows(data: State, today: string, assets: boolean) {
  const paid = paidPeriods(data.payments)
  return data.items
    .filter((i) => (i.kind !== 'subscription') === assets)
    .map((i) => {
      const bill = nextDue(i, paid, today)
      const end = expiry(i)
      return {
        i,
        bill,
        end,
        date: [bill, end].filter(Boolean).sort()[0] || '',
        cost: monthly(i, data.settings, data.fx),
        search: [i.name, i.tags, i.category, i.host, i.provider, i.ip, i.notes].join(' ').toLowerCase(),
      }
    })
}
type InventoryRow = ReturnType<typeof inventoryRows>[number]
const col = createColumnHelper<typeof features, InventoryRow>()
function inventoryColumns(locale: string) {
  const byName = new Intl.Collator(locale)
  return col.columns([
    col.accessor('search', { filterFn: (row, _, term: string) => row.original.search.includes(term) }),
    col.accessor((row) => row.i.category, {
      id: 'category',
      filterFn: (row, _, value) => row.original.i.category === value,
    }),
    col.accessor((row) => row.i.status, {
      id: 'status',
      filterFn: (row, _, value) => row.original.i.status === value,
    }),
    col.accessor((row) => row.i.name, {
      id: 'name',
      sortFn: (a, b) => byName.compare(a.original.i.name, b.original.i.name),
    }),
    col.accessor('date', {
      sortFn: (a, b) => (a.original.date || 'z').localeCompare(b.original.date || 'z'),
    }),
    col.accessor('cost', { sortFn: (a, b) => a.original.cost - b.original.cost }),
  ])
}

export function useInventory(
  data: State,
  today: string,
  assets: boolean,
  query: string,
  category: string,
  status: string,
  sort: string,
  locale = 'zh-CN',
) {
  const columns = useMemo(() => inventoryColumns(locale), [locale])
  const all = useMemo(() => inventoryRows(data, today, assets), [data, today, assets])
  const categories = useMemo(() => [...new Set(all.map((row) => row.i.category))], [all])
  const state = useMemo(
    () => ({
      columnFilters: [
        { id: 'search', value: query.trim().toLowerCase() },
        { id: 'category', value: category },
        { id: 'status', value: status },
      ].filter((filter) => filter.value),
      sorting: [{ id: sort, desc: sort === 'cost' }],
    }),
    [query, category, status, sort],
  )
  const table = useTable({ features, columns, data: all, getRowId: (row) => row.i.id, state })
  return { categories, rows: table.getRowModel().rows }
}
