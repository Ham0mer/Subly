// @vitest-environment jsdom
import { Notification } from 'animal-island-ui'
import { QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, test, expect } from 'vitest'
import { act, render, screen, cleanup, fireEvent, within, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { api, createAppQueryClient, queryClient } from '../../../lib/client'
import { useAppStore } from '../../../components/Ledger'
import { defaults } from '../../../lib/ledger/model.ts'
import i18n from '../../../i18n'
import { ReminderFields } from '../ReminderFields'
import { Backup } from '../Backup'
import { ServicePanel } from '../Services'
import { CurrencyRates } from '../CurrencyRates'
import { Notifications } from '../../notifications/Notifications'

const adapter = api.defaults.adapter
const data = { items: [], notices: [], payments: [], settings: defaults, smtp: false }
const session = { status: 'ready' as const, today: '2026-12-22', hour: 12, data }
let client: ReturnType<typeof createAppQueryClient>
beforeEach(async () => {
  await i18n.changeLanguage('zh-CN')
  useAppStore.setState({ session })
  client = createAppQueryClient()
})
afterEach(() => {
  act(() => Notification.destroy())
  cleanup()
  api.defaults.adapter = adapter
  client.clear()
  queryClient.clear()
  useAppStore.setState(useAppStore.getInitialState(), true)
})
function show(component: React.ReactNode) {
  render(<QueryClientProvider client={client}>{component}</QueryClientProvider>)
}
const button = (name: string) => screen.getByRole('button', { name })
function edit(element: HTMLElement, value: string) {
  fireEvent.change(element, { target: { value } })
}
function Rates() {
  const [settings, set] = useState(defaults)
  return <CurrencyRates settings={settings} patch={(patch) => set((prev) => ({ ...prev, ...patch }))} />
}
test('可搜索币种并换算人民币，切换语言后清空手动值恢复自动报价', async () => {
  useAppStore.setState({
    session: {
      ...session,
      data: {
        ...data,
        fx: { rates: { THB: 0.2 }, configured: true, refreshing: false, invalidKey: false },
      },
    },
  })
  show(<Rates />)
  const box = screen.getByRole('combobox', { name: '币种' })
  fireEvent.click(box)
  edit(box, 'THB')
  fireEvent.click(await screen.findByRole('option', { name: /THB/ }))
  fireEvent.click(button('添加 THB'))
  edit(screen.getByRole('spinbutton', { name: '换算金额' }), '100')
  expect(screen.getByText(/¥20.00/)).toBeTruthy()
  const field = screen.getByRole('spinbutton', { name: 'THB 手动汇率' })
  edit(field, '0.205')
  expect(screen.getByText(/¥20.50/)).toBeTruthy()
  await act(async () => {
    await i18n.changeLanguage('en')
  })
  expect(screen.getByText(/Thai Baht/)).toBeTruthy()
  edit(field, '')
  expect(screen.getByText(/CN¥20.00/)).toBeTruthy()
  fireEvent.click(button('Remove THB'))
  expect(screen.queryByRole('spinbutton', { name: 'THB manual rate' })).toBeNull()
})
const info = {
  telegramChat: '',
  origins: [],
  sameSite: 'strict',
  smtpPort: 465,
  scmaxEnabled: true,
  barkEnabled: true,
  telegramEnabled: true,
  mailEnabled: true,
}
test('渠道首次读取和重试时报告加载状态，后台刷新失败仍保留正在编辑的内容', async () => {
  let fail!: () => void
  let finish!: () => void
  const first = new Promise<void>((resolve) => {
    fail = resolve
  })
  const retry = new Promise<void>((resolve) => {
    finish = resolve
  })
  let calls = 0
  api.defaults.adapter = async (config) => {
    calls += 1
    if (calls === 1) await first
    if (calls !== 2) throw new Error('offline')
    await retry
    return { config, headers: {}, status: 200, statusText: 'OK', data: info }
  }
  show(<ServicePanel />)
  expect(screen.getByRole('status').textContent).toBe('正在读取配置…')
  expect(screen.queryByText('Bark')).toBeNull()
  fail()
  fireEvent.click(await screen.findByRole('button', { name: '加载失败，点击重试' }))
  expect((await screen.findByRole('status')).textContent).toBe('正在读取配置…')
  finish()
  fireEvent.click(await screen.findByText('Bark'))
  const field = screen.getByLabelText('Bark 设备密钥')
  edit(field, 'unsaved')
  await act(() => client.refetchQueries())
  await screen.findByRole('button', { name: '加载失败，点击重试' })
  expect(screen.queryByText('正在读取配置…')).toBeNull()
  expect(screen.getByDisplayValue('unsaved')).toBe(field)
})
test('新推送渠道校验密钥，保存后隐藏原值，测试仅发送渠道名', async () => {
  const writes: unknown[] = []
  let finish!: () => void
  const saving = new Promise<void>((resolve) => {
    finish = resolve
  })
  api.defaults.adapter = async (config) => {
    if (config.method !== 'get') writes.push(JSON.parse(config.data))
    let result: unknown = info
    if (config.method === 'patch') {
      await saving
      result = { ...info, barkKey: true }
    }
    if (config.url === 'state') result = data
    if (config.method === 'post') result = { ok: true }
    return { config, headers: {}, status: 200, statusText: 'OK', data: result }
  }
  show(<ServicePanel />)
  fireEvent.click(await screen.findByText('Bark'))
  edit(screen.getByLabelText('Bark 设备密钥'), 'https://wrong.example')
  fireEvent.click(button('保存Bark'))
  expect((await screen.findByRole('alert')).textContent).toMatch(/设备密钥/)
  expect(writes).toHaveLength(0)
  edit(screen.getByLabelText('Bark 设备密钥'), 'test-device')
  fireEvent.click(screen.getByText('Telegram'))
  fireEvent.click(button('保存Bark'))
  await waitFor(() => expect(button('保存Telegram').hasAttribute('disabled')).toBe(true))
  finish()
  await screen.findByText('已配置')
  await waitFor(() => expect(button('保存Telegram').hasAttribute('disabled')).toBe(false))
  expect(screen.queryByDisplayValue('test-device')).toBeNull()
  const bark = within(screen.getByRole('region', { name: /Bark/ }))
  fireEvent.click(bark.getByRole('button', { name: '测试已保存的配置' }))
  await waitFor(() =>
    expect(writes).toEqual([{ barkKey: 'test-device', barkEnabled: true }, { channel: 'bark' }]),
  )
})
test('通知中心分别显示渠道状态，旧邮件记录仍可阅读', () => {
  useAppStore.setState({
    session: {
      ...session,
      data: {
        ...data,
        notices: [
          {
            key: '1',
            title: '已付款',
            message: 'test',
            mail: 'sent',
            created: '2026-12-20T02:00:00Z',
            attempts: 1,
            nextTry: 0,
            read: true,
          },
          {
            key: '2',
            title: '即将续费',
            message: 'test',
            mail: 'off',
            created: '2026-12-21T02:00:00Z',
            attempts: 0,
            nextTry: 0,
            read: false,
            push: {
              bark: { status: 'sent', nextTry: 0, attempts: 1 },
              telegram: { status: 'failed', nextTry: 0, attempts: 4 },
            },
          },
        ],
      },
    },
  })
  show(<Notifications />)
  expect(screen.getByText(/Bark · 已发送/)).toBeTruthy()
  expect(screen.getByText(/Telegram · 发送失败/)).toBeTruthy()
  expect(screen.getByText(i18n.t('Email sent'))).toBeTruthy()
  expect(screen.queryByText(i18n.t('In-app only'))).toBeNull()
})
test('导出时拒绝重复使用登录密码和两次口令不一致', async () => {
  show(<Backup />)
  for (const title of ['本机登录密码', '独立备份口令', '确认备份口令'])
    edit(screen.getByLabelText(title), 'same-example')
  fireEvent.click(button('导出加密备份'))
  expect((await screen.findByRole('alert')).textContent).toContain('备份口令必须')
  edit(screen.getByLabelText('独立备份口令'), 'another-example')
  fireEvent.click(button('导出加密备份'))
  await screen.findByText('两次输入的备份口令不一致。')
})
test('无效备份不发请求，切换导入导出会清空文件和口令', async () => {
  const requests: string[] = []
  api.defaults.adapter = async (config) => {
    requests.push(config.url || '')
    throw new Error('Unexpected request')
  }
  show(<Backup />)
  fireEvent.click(button('导入'))
  const choose = await screen.findByRole('button', { name: '选择备份文件' })
  expect(within(choose.closest('form')!).getAllByRole('button')).toEqual([choose, button('预览导入')])
  choose.focus()
  await act(() => i18n.changeLanguage('en'))
  expect(document.activeElement).toBe(button('Choose backup file'))
  await act(() => i18n.changeLanguage('zh-CN'))
  const file = new File(['{broken'], 'broken.json', { type: 'application/json' })
  fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } })
  await screen.findByText('broken.json')
  edit(screen.getByLabelText('本机登录密码'), 'local-example')
  edit(screen.getByLabelText('独立备份口令'), 'another-example')
  fireEvent.click(button('预览导入'))
  await screen.findByText('请选择有效的 Subly 加密备份。')
  fireEvent.click(button('导出'))
  expect(screen.getByLabelText('确认备份口令')).toHaveProperty('value', '')
  expect(screen.getByLabelText('本机登录密码')).toHaveProperty('value', '')
  fireEvent.click(button('导入'))
  expect(screen.queryByText('broken.json')).toBeNull()
  expect(button('预览导入').hasAttribute('disabled')).toBe(true)
  expect(requests).toEqual([])
})

test.each(['成功', '过期'])(
  '导入先预览，取消二次确认不会写入，确认只携带一次性凭证（%s）',
  async (result) => {
    const restore =
      result === '成功'
        ? { ok: true, device: { language: 'zh-CN', ios: false } }
        : { success: false, error: '请重新预览备份' }
    const requests: { url?: string; payload: unknown }[] = []
    api.defaults.adapter = async (config) => {
      requests.push({ url: config.url, payload: JSON.parse(config.data) })
      return {
        config,
        headers: {},
        status: 200,
        statusText: 'OK',
        data: config.url?.endsWith('preview')
          ? {
              token: 'test-token',
              created: '2026-12-22T00:00:00Z',
              items: 4,
              payments: 12,
              notices: 5,
              manualRates: 3,
              automaticRates: 7,
              origins: [],
              channels: ['Bark'],
              apiKeys: 0,
            }
          : restore,
      }
    }
    show(<Backup />)
    fireEvent.click(button('导入'))
    await screen.findByRole('button', { name: '选择备份文件' })
    const file = new File(
      [
        JSON.stringify({
          version: 1,
          format: 'subly',
          salt: 'a'.repeat(24),
          iv: 'b'.repeat(16),
          tag: 'c'.repeat(24),
          ciphertext: 'abcd',
        }),
      ],
      'test.json',
      { type: 'application/json' },
    )
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } })
    await screen.findByText('test.json')
    edit(screen.getByLabelText('本机登录密码'), 'local-example')
    edit(screen.getByLabelText('独立备份口令'), 'another-example')
    fireEvent.click(button('预览导入'))
    await screen.findByText(/4 个项目 · 12 笔付款/)
    expect(screen.queryByDisplayValue('another-example')).toBeNull()
    fireEvent.click(button('替换当前账本'))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '取消' }))
    expect(requests.map((entry) => entry.url)).toEqual(['admin/backup/preview'])
    fireEvent.click(button('替换当前账本'))
    const confirm = await screen.findByRole('button', { name: '确认替换' })
    fireEvent.click(confirm)
    fireEvent.click(confirm)
    await waitFor(() =>
      expect(requests[1]).toEqual({
        url: 'admin/backup/restore',
        payload: { token: 'test-token', confirm: true },
      }),
    )
    if (result === '过期') {
      await screen.findByText('请重新预览备份')
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(screen.queryByText('test.json')).toBeNull()
      expect(button('预览导入').hasAttribute('disabled')).toBe(true)
      expect(screen.getByLabelText('本机登录密码')).toHaveProperty('value', '')
      expect(screen.getByLabelText('独立备份口令')).toHaveProperty('value', '')
    }
    expect(requests).toHaveLength(2)
  },
)

test('时区允许搜索别名，海岛时间选择器只保存小时和分钟，切换语言即时生效', async () => {
  function Form() {
    const [settings, set] = useState(defaults)
    return (
      <>
        <ReminderFields {...settings} patch={(patch) => set((prev) => ({ ...prev, ...patch }))} />
        <output aria-label="Reminder">
          {settings.timezone} {settings.time}
        </output>
      </>
    )
  }
  show(<Form />)
  const zone = screen.getByRole('combobox', { name: '时区' })
  fireEvent.click(zone)
  edit(zone, 'US/Pacific')
  fireEvent.click(await screen.findByRole('option', { name: 'US/Pacific' }))
  const time = screen.getByRole('combobox', { name: '每日提醒时间' })
  expect(time.textContent).toBe('09:00')
  fireEvent.click(time)
  await screen.findByRole('dialog', { name: '每日提醒时间' })
  expect(time.textContent).toBe('09:00')
  fireEvent.click(await screen.findByRole('button', { name: '08 时' }))
  await act(() => i18n.changeLanguage('en'))
  fireEvent.click(screen.getByRole('button', { name: '15 Minute' }))
  fireEvent.click(screen.getByRole('button', { name: 'OK' }))
  expect(screen.getByRole('status', { name: 'Reminder' }).textContent).toBe('US/Pacific 08:15')
})
