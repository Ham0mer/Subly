// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { blank, defaults } from '../../../lib/ledger/model.ts'
import { useAppStore } from '../../../components/Ledger'
import { api, createAppQueryClient } from '../../../lib/client'
import i18n from '../../../i18n'
import { ItemForm } from '../ItemForm'

const original = api.defaults.adapter
afterEach(async () => {
  cleanup()
  api.defaults.adapter = original
  useAppStore.setState(useAppStore.getInitialState(), true)
  await i18n.changeLanguage('zh-CN')
})

test('英文模板在编辑框显示翻译，提交时保留原分类，自定义分类原样发送', async () => {
  await i18n.changeLanguage('en')
  useAppStore.setState({
    session: {
      status: 'ready',
      today: '2028-01-01',
      hour: 10,
      data: { settings: defaults, items: [], payments: [], notices: [], smtp: false },
    },
  })
  const categories: string[] = []
  api.defaults.adapter = async (config) => {
    if (config.method !== 'post' || config.url !== 'items') throw new Error('Unexpected request')
    categories.push(JSON.parse(config.data).category)
    return {
      config,
      headers: {},
      status: 200,
      statusText: 'OK',
      data: { success: false, field: 'name', error: 'Duplicate name' },
    }
  }
  const client = createAppQueryClient()
  render(
    <QueryClientProvider client={client}>
      <ItemForm kind="subscription" />
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Use template Spotify' }))
  const category = screen.getByRole('textbox', { name: 'Category' })
  expect((category as HTMLInputElement).value).toBe('Entertainment')
  const button = screen.getByRole('button', { name: 'Add item' })
  fireEvent.click(button)
  expect((await screen.findByRole('alert')).textContent).toBe('Duplicate name')
  expect(categories).toEqual(['影音娱乐'])
  fireEvent.change(category, { target: { value: 'Music & podcasts' } })
  fireEvent.click(button)
  await waitFor(() => expect(categories).toEqual(['影音娱乐', 'Music & podcasts']))
  client.clear()
})

test('编辑已有美区图标时搜索默认使用中国大陆，手选地区在切换面板后保留', async () => {
  await i18n.changeLanguage('zh-CN')
  const item = { ...blank('server', '2028-01-01'), id: 'server', name: 'example', logo: 'ios:us:123456' }
  useAppStore.setState({
    session: {
      status: 'ready',
      today: '2028-01-01',
      hour: 10,
      data: { settings: defaults, items: [item], payments: [], notices: [], smtp: false },
    },
  })
  const calls: Record<string, string>[] = []
  api.defaults.adapter = async (config) => {
    const url = new URL(config.url!, 'https://example.test/')
    const region = url.searchParams.get('region')
    calls.push(Object.fromEntries(url.searchParams))
    const data = [{ id: 'ios:' + region + ':87654321', name: 'Reader ' + region, developer: 'Test' }]
    return { config, headers: {}, status: 200, statusText: 'OK', data }
  }
  const client = createAppQueryClient()
  render(
    <QueryClientProvider client={client}>
      <ItemForm kind="server" item={item} />
    </QueryClientProvider>,
  )
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const region = () => screen.getByRole('combobox', { name: 'App Store 地区' })
  click('选图标')
  expect(region().textContent).toContain('中国大陆')
  fireEvent.click(region())
  fireEvent.click(await screen.findByRole('option', { name: '日本' }))
  click('品牌库')
  click('App Store')
  expect(region().textContent).toContain('日本')
  const search = screen.getByRole('textbox', { name: '搜索图标' })
  fireEvent.change(search, { target: { value: 'https://apps.apple.com/us/app/reader/id87654321?l=en' } })
  click('App Store')
  await screen.findByText('Reader jp')
  fireEvent.click(region())
  fireEvent.click(await screen.findByRole('option', { name: '中国大陆' }))
  expect(screen.queryByText('Reader jp')).toBeNull()
  fireEvent.click(await screen.findByText('Reader cn'))
  expect(calls).toEqual([
    { q: '87654321', region: 'jp' },
    { q: '87654321', region: 'cn' },
  ])
  expect(screen.getByRole('link', { name: 'App Store' }).getAttribute('href')).toBe(
    'https://apps.apple.com/cn/app/id87654321',
  )
  client.clear()
})
