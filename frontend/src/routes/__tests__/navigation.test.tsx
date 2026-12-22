// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { afterEach, expect, test, vi } from 'vitest'
import { defaults } from '../../lib/ledger/model.ts'
import { useAppStore } from '../../components/Ledger'
import i18n from '../../i18n'
import { AppSkeleton, pageLoading } from '../../components/PageSkeleton'
import { Route as root } from '../__root'
import { routeTree as appRoutes } from '../../routeTree.gen'

afterEach(async () => {
  cleanup()
  await i18n.changeLanguage('zh-CN')
  useAppStore.setState(useAppStore.getInitialState(), true)
  vi.unstubAllGlobals()
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo')
})

test('首屏仅报告一次加载状态，切换语言即时更新，登录与账本占位均不可操作', async () => {
  await i18n.changeLanguage('zh-CN')
  const { rerender } = render(<AppSkeleton path="/" />)
  expect(screen.getByRole('status').textContent).toBe('加载中…')
  expect(screen.queryByRole('textbox', { hidden: true })).toBeNull()
  rerender(<AppSkeleton path="/home" />)
  await act(() => i18n.changeLanguage('zh-TW'))
  expect(screen.getByRole('status').textContent).toBe('載入中…')
  await act(() => i18n.changeLanguage('en'))
  expect(screen.getByRole('status').textContent).toBe('Loading…')
  expect(screen.queryByRole('link', { hidden: true })).toBeNull()
  expect(screen.queryByRole('button', { hidden: true })).toBeNull()
})

function ready() {
  vi.stubGlobal('scrollTo', vi.fn())
  HTMLElement.prototype.scrollTo = vi.fn()
  useAppStore.setState({
    session: {
      status: 'ready',
      data: { settings: defaults, items: [], payments: [], notices: [], smtp: false },
      today: '2028-01-01',
      hour: 10,
    },
  })
}

test('根地址直接进入总览，空账本显示真实空态并结束加载', async () => {
  ready()
  const history = createMemoryHistory({ initialEntries: ['/'] })
  const router = createRouter({ routeTree: appRoutes, history, ...pageLoading })
  render(<RouterProvider router={router} />)
  await screen.findByText('从第一项订阅开始')
  expect(history.location.pathname).toBe('/home')
  expect(history.length).toBe(1)
  await screen.findByText('暂无支出数据')
  expect(screen.queryByText('加载中…')).toBeNull()
})

test('慢速路由在正文中报告加载状态，完成后移除占位并保留导航', async () => {
  ready()
  let finish!: () => void
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  const layout = createRootRoute({ component: root.options.component })
  const routeTree = layout.addChildren([
    createRoute({
      getParentRoute: () => layout,
      path: '/calendar',
      loader: () => pending,
      component: () => <p>日期明细</p>,
    }),
  ])
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ['/calendar'] }),
    ...pageLoading,
  })
  render(<RouterProvider router={router} />)
  expect(screen.getByRole('status').textContent).toBe('加载中…')
  const link = (await screen.findAllByRole('link', { name: /续费日历/ }))[0]
  expect(within(screen.getByRole('main')).getByRole('status')).toBe(screen.getByRole('status'))
  link.focus()
  finish()
  await screen.findByText('日期明细')
  expect(screen.queryByRole('status')).toBeNull()
  expect(document.activeElement).toBe(link)
})

test('数字资产页面尚未加载时，订阅内容保留订阅标题和对应的添加操作', async () => {
  ready()
  let finish!: () => void
  const pending = new Promise<void>((resolve) => {
    finish = resolve
  })
  const layout = createRootRoute({ component: root.options.component })
  const routeTree = layout.addChildren([
    createRoute({ getParentRoute: () => layout, path: '/subs', component: () => <p>订阅列表</p> }),
    createRoute({
      getParentRoute: () => layout,
      path: '/assets',
      loader: () => pending,
      component: () => <p>资产列表</p>,
    }),
  ])
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/subs'] }) })
  render(<RouterProvider router={router} />)
  await screen.findByText('订阅列表')
  fireEvent.click(screen.getAllByRole('link', { name: /数字资产/ })[0])
  await waitFor(() => expect(router.history.location.pathname).toBe('/assets'))
  expect(screen.getByText('订阅列表')).toBeTruthy()
  expect(screen.getByRole('heading', { name: '我的订阅' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '添加订阅' })).toBeTruthy()
  finish()
  await screen.findByText('资产列表')
  expect(screen.getByRole('heading', { name: '数字资产' })).toBeTruthy()
  expect(screen.getByRole('button', { name: '添加资产' })).toBeTruthy()
  await act(async () => {
    await i18n.changeLanguage('en')
  })
  const mobile = within(screen.getByRole('navigation', { name: 'Mobile navigation' }))
  const link = mobile.getByRole('link', { name: 'My subscriptions' })
  expect(within(link).getByText('Plans')).toBeTruthy()
  expect(mobile.getByRole('link', { name: 'Digital assets' }).getAttribute('aria-current')).toBe('page')
})
