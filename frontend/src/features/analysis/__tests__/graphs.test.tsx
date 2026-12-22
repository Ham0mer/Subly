// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { useAppStore } from '../../../components/Ledger'
import i18n from '../../../i18n'
import { formatMoney } from '../../../lib/format'
import { blank, defaults } from '../../../lib/ledger/model.ts'
import Graphs from '../Graphs'

beforeEach(async () => {
  await i18n.changeLanguage('zh-CN')
  setLedger()
})

function setLedger(payment = 90) {
  const item = {
    ...blank('subscription', '2027-12-31'),
    id: 'plan',
    name: 'Music',
    category: '影音娱乐',
    amount: 30,
    currency: 'CNY' as const,
  }
  useAppStore.setState({
    session: {
      status: 'ready',
      today: '2028-01-12',
      hour: 11,
      data: {
        settings: defaults,
        items: [item],
        payments: [
          {
            id: 'payment',
            itemId: item.id,
            name: item.name,
            category: '原分类',
            due: item.due,
            paid: '2028-01-01',
            currency: 'CNY',
            amount: payment,
            rate: 1,
            cny: payment,
          },
        ],
        notices: [],
        smtp: false,
      },
    },
  })
}

afterEach(async () => {
  cleanup()
  useAppStore.setState(useAppStore.getInitialState(), true)
  await i18n.changeLanguage('zh-CN')
})

const figure = (name: string) => within(screen.getByRole('figure', { name }))

test('总览切换跨年范围，键盘可浏览、锁定并解除读数', async () => {
  render(<Graphs year="2028" month="2028-01" paid={false} />)
  const trend = figure('支出趋势')
  expect(trend.getByText('查看数据（6）')).toBeTruthy()
  fireEvent.click(trend.getByRole('combobox', { name: '趋势范围' }))
  fireEvent.click(await screen.findByRole('option', { name: '近 12 个月' }))
  fireEvent.click(trend.getByText('查看数据（12）'))
  expect(trend.getByRole('cell', { name: '2027年2月' })).toBeTruthy()
  const december = trend.getByRole('button', { name: /2027年12月/ })
  act(() => december.focus())
  fireEvent.keyDown(december, { key: 'ArrowRight' })
  const january = trend.getByRole('button', { name: /2028年1月/ })
  expect(document.activeElement).toBe(january)
  fireEvent.keyDown(january, { key: 'Enter' })
  expect(screen.getByRole('tooltip').textContent).toContain('¥120.00')
  expect(trend.getByRole('button', { name: '解除锁定' })).toBeTruthy()
  fireEvent.keyDown(january, { key: 'Escape' })
  expect(screen.queryByRole('tooltip')).toBeNull()
  expect(january.getAttribute('aria-pressed')).toBe('false')
})

test('环形图展示分类金额和占比，隐藏、恢复图例后仍能按实付筛选', () => {
  const page = render(<Graphs year="2028" month="2028-01" paid={false} />)
  const ring = figure('分类占比')
  const legend = (name: string) => ring.getByRole('button', { name })
  fireEvent.click(ring.getByRole('button', { name: /原分类.*90/ }))
  expect(screen.getByRole('tooltip').textContent).toContain('占比 75%')
  fireEvent.click(legend('原分类'))
  expect(ring.getByText('¥30.00', { selector: 'text' })).toBeTruthy()
  fireEvent.click(legend('影音娱乐'))
  expect(ring.getByText('已隐藏全部分类')).toBeTruthy()
  fireEvent.click(ring.getAllByRole('button', { name: '显示全部分类' })[0])
  expect(ring.getByText('¥120.00')).toBeTruthy()
  page.rerender(<Graphs year="2028" paid />)
  expect(figure('支出趋势').queryByRole('combobox')).toBeNull()
  expect(ring.getByText('年度已付', { selector: 'span' })).toBeTruthy()
  expect(ring.queryByRole('button', { name: '影音娱乐' })).toBeNull()
  expect(legend('原分类')).toBeTruthy()
  expect(ring.getByText('查看数据（1）')).toBeTruthy()
})

test('空账期保留全年零值趋势，环形图不产生虚假分类', () => {
  render(<Graphs year="2026" paid />)
  const trend = figure('支出趋势')
  fireEvent.click(trend.getByText('查看数据（12）'))
  expect(trend.getAllByRole('cell', { name: '¥0.00' })).toHaveLength(12)
  const ring = figure('分类占比')
  expect(ring.getByText('暂无支出数据')).toBeTruthy()
  expect(ring.queryByRole('button')).toBeNull()
  expect(ring.queryByText('合计')).toBeNull()
})

test('大额支出仅在绘图区缩写，读屏、提示与明细保留到分', () => {
  setLedger(1234567.89)
  render(<Graphs year="2028" paid />)
  const ring = figure('分类占比')
  expect(ring.getByText('¥123.5万')).toBeTruthy()
  const full = '¥1,234,567.89'
  fireEvent.click(ring.getByRole('button', { name: '年度已付，原分类，' + full }))
  expect(screen.getByRole('tooltip').textContent).toContain(full)
  const trend = figure('支出趋势')
  fireEvent.click(trend.getByText('查看数据（12）'))
  expect(trend.getByRole('cell', { name: full })).toBeTruthy()
  fireEvent.click(ring.getByText('查看数据（1）'))
  expect(ring.getByRole('cell', { name: full })).toBeTruthy()
})

test('切换界面语言即时更新图表、图例和明细，并保留自定义分类原文', async () => {
  render(<Graphs year="2028" month="2028-01" paid={false} />)
  await act(async () => {
    await i18n.changeLanguage('en')
  })
  const ring = figure('By category')
  expect(ring.getByText('Total')).toBeTruthy()
  expect(ring.getByRole('button', { name: 'Entertainment' })).toBeTruthy()
  expect(ring.getByRole('button', { name: '原分类' })).toBeTruthy()
  const trend = figure('Spending trend')
  fireEvent.click(trend.getByText('View data (6)'))
  expect(trend.getByRole('columnheader', { name: 'Value' })).toBeTruthy()
  expect(trend.getByRole('cell', { name: 'January 2028' })).toBeTruthy()
  expect(trend.getByRole('cell', { name: formatMoney(120, 'en-US') })).toBeTruthy()
  await act(async () => {
    await i18n.changeLanguage('zh-TW')
  })
  expect(figure('分類佔比').getByText('合計')).toBeTruthy()
  expect(figure('支出趨勢').getByText('檢視資料（6）')).toBeTruthy()
})
