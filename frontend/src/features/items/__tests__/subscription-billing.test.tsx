// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { blank, defaults, type Item, type Payment } from '../../../lib/ledger/model.ts'
import { useAppStore } from '../../../components/Ledger'
import i18n from '../../../i18n'
import { api, createAppQueryClient } from '../../../lib/client'
import { ItemForm } from '../ItemForm'
import { Detail } from '../Detail'
import { PaymentForm } from '../PaymentForm'

const original = api.defaults.adapter
const today = '2026-12-22'

beforeEach(async () => {
  await i18n.changeLanguage('zh-CN')
})
afterEach(async () => {
  cleanup()
  api.defaults.adapter = original
  useAppStore.setState(useAppStore.getInitialState(), true)
  await i18n.changeLanguage('zh-CN')
})

function editor(item?: Item, payments: Payment[] = [], details = false) {
  useAppStore.setState({
    session: {
      status: 'ready',
      today,
      hour: 11,
      data: { settings: defaults, items: item ? [item] : [], payments, notices: [], smtp: false },
    },
  })
  return render(
    <QueryClientProvider client={createAppQueryClient()}>
      {details && item ? <Detail id={item.id} /> : <ItemForm kind="subscription" item={item} />}
    </QueryClientProvider>,
  )
}
const button = (name: string) => screen.getByRole('button', { name })
function setDate(title: string, date: string) {
  fireEvent.click(button(title))
  const picker = within(screen.getByRole('dialog'))
  fireEvent.click(picker.getByRole('button', { name: '手动输入' }))
  const input = picker.getByRole('textbox')
  expect(document.activeElement).toBe(input)
  fireEvent.change(input, { target: { value: date } })
  fireEvent.keyDown(input, { key: 'Enter' })
}

test('手动月付按起始日期预览，改周期重算，开关可关闭，服务端错误显示在日期下', async () => {
  let sent
  api.defaults.adapter = async (config) => {
    sent = JSON.parse(config.data)
    return {
      config,
      headers: {},
      status: 200,
      statusText: 'OK',
      data: { success: false, field: 'due', error: '请重新核对日期' },
    }
  }
  editor()
  fireEvent.click(button('套用 Spotify'))
  fireEvent.click(screen.getByRole('combobox', { name: '续费方式' }))
  fireEvent.click(await screen.findByRole('option', { name: '手动续费' }))
  fireEvent.change(screen.getByRole('spinbutton', { name: '原币金额' }), { target: { value: '30' } })
  setDate('起始日期', '20261213')
  expect(button('下次续费日').textContent).toContain('2027-01-13')
  expect(screen.getByRole('status').textContent).toContain('¥30.00')
  const cycle = screen.getByRole('combobox', { name: '周期' })
  fireEvent.click(cycle)
  fireEvent.click(await screen.findByRole('option', { name: '每季度' }))
  expect(button('下次续费日').textContent).toContain('2027-03-13')
  fireEvent.click(cycle)
  fireEvent.click(await screen.findByRole('option', { name: '每月' }))
  const toggle = screen.getByRole('switch', { name: '补记已付账期' })
  expect(toggle.getAttribute('aria-checked')).toBe('true')
  fireEvent.keyDown(toggle, { key: ' ' })
  expect(toggle.getAttribute('aria-checked')).toBe('false')
  fireEvent.click(button('确认添加'))
  expect((await screen.findByRole('alert')).textContent).toContain('请重新核对日期')
  expect(sent).toMatchObject({ mode: 'manual', start: '2026-12-13', due: '2027-01-13', backfill: false })
})

test('编辑旧订阅时可补填起始日期，自动计算和提交已付账期', async () => {
  let sent
  api.defaults.adapter = async (config) => {
    sent = JSON.parse(config.data)
    return {
      config,
      headers: {},
      status: 200,
      statusText: 'OK',
      data: { success: false, field: 'start', error: '请核对起始日期' },
    }
  }
  editor({ ...blank('subscription', '2026-12-13'), mode: 'manual', amount: 30, id: 's', name: 'Music' })
  expect(button('起始日期').textContent).toContain('选择日期')
  expect(button('下次续费日').textContent).toContain('2026-12-13')
  setDate('起始日期', '20261213')
  expect(button('下次续费日').textContent).toContain('2027-01-13')
  expect(screen.getByRole('status').textContent).toContain('1 期')
  fireEvent.click(button('保存修改'))
  expect((await screen.findByRole('alert')).textContent).toBe('请核对起始日期')
  expect(sent).toMatchObject({ start: '2026-12-13', due: '2027-01-13', backfill: true })
})

test('下次续费日可调整，拒绝逆序日期，不把一次性付款当作周期订阅', async () => {
  editor()
  fireEvent.click(button('套用 Spotify'))
  fireEvent.change(screen.getByRole('spinbutton', { name: '原币金额' }), { target: { value: '30' } })
  setDate('起始日期', '20261013')
  setDate('下次续费日', '20261213')
  expect(screen.getByRole('status').textContent).toContain('¥60.00')
  setDate('下次续费日', '20261012')
  fireEvent.click(button('确认添加'))
  expect((await screen.findByRole('alert')).textContent).toBe('下次续费日须晚于起始日期')
  const cycle = screen.getByRole('combobox', { name: '周期' })
  fireEvent.click(cycle)
  fireEvent.click(await screen.findByRole('option', { name: '一次性' }))
  expect(screen.queryByRole('status')).toBeNull()
  expect(button('扣费日期').textContent).toContain('2026-10-13')
  fireEvent.click(cycle)
  fireEvent.click(await screen.findByRole('option', { name: '每月' }))
  expect(button('起始日期').textContent).toContain('2026-10-13')
  expect(button('下次续费日').textContent).toContain('2027-01-13')
})

test('编辑时不会自动开启补记，切换语言和试用即时更新表单', async () => {
  editor({
    ...blank('subscription', '2027-01-13'),
    start: '2026-10-13',
    amount: 10,
    id: 's',
    name: 'Music',
  })
  expect(screen.getByRole('status').textContent).toContain('¥30.00')
  expect(screen.getByRole('switch', { name: '补记已付账期' }).getAttribute('aria-checked')).toBe('false')
  await act(() => i18n.changeLanguage('en'))
  expect(button('Start date').textContent).toContain('2026-10-13')
  expect(screen.getByRole('status').textContent).toContain('CN¥30.00')
  await act(() => i18n.changeLanguage('zh-TW'))
  expect(button('下次續費日').textContent).toContain('2027-01-13')
  fireEvent.click(screen.getByRole('switch', { name: '免費試用' }))
  expect(screen.queryByRole('status')).toBeNull()
  expect(button('試用結束日')).toBeTruthy()
  fireEvent.click(screen.getByRole('switch', { name: '免費試用' }))
  expect(button('起始日期').textContent).toContain('2026-10-13')
})

test.each(['新增', '更正'])('付款表单按账期提交，%s时使用对应的汇率和付款日', async (mode) => {
  const item = {
    ...blank('subscription', '2026-11-01'),
    name: 'Music',
    id: 's',
    currency: 'USD',
    amount: 12,
  }
  const payment: Payment = {
    id: 'p',
    itemId: item.id,
    name: item.name,
    category: item.category,
    currency: item.currency,
    amount: 10,
    rate: 7,
    cny: 70,
    due: '2026-12-01',
    paid: '2026-12-03',
  }
  const settings = { ...defaults, rates: { CNY: 1, USD: 8 } }
  useAppStore.setState({
    session: {
      status: 'ready',
      today,
      hour: 11,
      data: { settings, items: [item], payments: [payment], notices: [], smtp: false },
    },
  })
  const calls: unknown[] = []
  api.defaults.adapter = async (config) => {
    calls.push([config.method, config.url, JSON.parse(config.data)])
    return {
      config,
      headers: {},
      status: 200,
      statusText: 'OK',
      data: { success: false, field: 'amount', error: '请核对实付金额' },
    }
  }
  const editing = mode === '更正'
  const target = editing ? { payment } : { item, date: today }
  const client = createAppQueryClient()
  render(
    <QueryClientProvider client={client}>
      <PaymentForm {...target} />
    </QueryClientProvider>,
  )
  expect(screen.getByText(editing ? /¥70.00/ : /¥96.00/)).toBeTruthy()
  fireEvent.click(button('保存付款'))
  await screen.findByText('请核对实付金额')
  expect(calls).toEqual([
    editing
      ? ['put', 'payments/p', { amount: 10, paid: '2026-12-03', due: '2026-12-01' }]
      : ['post', 'items/s/pay', { amount: 12, paid: today, due: today }],
  ])
  client.clear()
})

test('编辑已付款的订阅显示真正的下次续费日，详情按历史实付统计已花费', () => {
  const item: Item = {
    ...blank('subscription', '2026-12-13'),
    id: 's',
    name: 'Music',
    mode: 'manual',
    amount: 30,
    start: '2026-11-13',
  }
  const history = ['2026-11-13', '2026-12-13'].map((due, index): Payment => ({
    id: String(index),
    itemId: 's',
    name: 'Music',
    category: 'Music',
    due,
    paid: due,
    currency: 'CNY',
    amount: 20 + index,
    rate: 1,
    cny: 20 + index,
    backfilled: index === 0,
  }))
  const view = editor(item, history)
  expect(button('下次续费日').textContent).toContain('2027-01-13')
  expect(screen.queryByRole('switch', { name: '补记已付账期' })).toBeNull()
  view.unmount()
  editor(item, history, true)
  expect(screen.getByText('起始日期').nextElementSibling?.textContent).toBe('2026-11-13')
  expect(screen.getByText('已花费').nextElementSibling?.textContent).toContain('¥41.00')
  expect(screen.getByText('自动补记')).toBeTruthy()
})
