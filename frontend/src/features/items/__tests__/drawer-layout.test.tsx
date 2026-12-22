// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { createCatalog } from '../../../lib/ledger/icons.ts'
import { defaults } from '../../../lib/ledger/model.ts'
import { Add, Brand, useAppStore } from '../../../components/Ledger'
import { VirtualList } from '../../../components/VirtualList'
import i18n from '../../../i18n'
import { createAppQueryClient } from '../../../lib/client'
import EditorDrawer from '../EditorDrawer'

// Vitest stubs CSS imports. Apply the real base and deferred styles in load order.
const styles = resolve(import.meta.dirname, '../../../styles')
const theme = readFileSync(new URL(import.meta.resolve('animal-island-ui/style')), 'utf8')
const baseStyles =
  theme.match(/:root\{--animal-primary-color:[^}]+\}/)![0] +
  readFileSync(resolve(styles, 'style.css'), 'utf8')
const pickerStyles = readFileSync(resolve(styles, 'icon-picker.css'), 'utf8')

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

function renderEditor() {
  useAppStore.setState({
    session: {
      status: 'ready',
      today: '2028-01-01',
      hour: 10,
      data: { settings: defaults, items: [], payments: [], notices: [], smtp: false },
    },
  })
  render(
    <QueryClientProvider client={createAppQueryClient()}>
      <style>{baseStyles}</style>
      <Add />
      <EditorDrawer />
    </QueryClientProvider>,
  )
}
test('关闭抽屉后焦点回到添加按钮，恢复焦点时不滚动页面', async () => {
  renderEditor()
  const title = i18n.t('Add subscription')
  const add = screen.getByRole('button', { name: title })
  add.focus()
  fireEvent.click(add)
  const dialog = screen.getByRole('dialog', { name: title })
  await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))
  const focus = vi.spyOn(add, 'focus')
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
  expect(document.activeElement).toBe(add)
  expect(focus).toHaveBeenNthCalledWith(1, { preventScroll: true })
})

test('桌面打开、关闭添加订阅抽屉时为滚动条保留相同空间', () => {
  renderEditor()
  const gutter = () => getComputedStyle(document.documentElement).getPropertyValue('scrollbar-gutter')
  const title = i18n.t('Add subscription')
  const before = gutter()
  fireEvent.click(screen.getByRole('button', { name: title }))
  expect(screen.getByRole('dialog', { name: title })).toBeTruthy()
  expect(document.body.style.overflow).toBe('hidden')
  expect(gutter()).toBe('stable')
  expect(gutter()).toBe(before)
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(document.body.style.overflow).toBe('')
  expect(gutter()).toBe(before)
})

test('页面、长列表和抽屉里的图标选择器共用滚动条配色', async () => {
  renderEditor()
  const rows = Array.from({ length: 51 }, (_, id) => ({ id: String(id) }))
  render(<VirtualList rows={rows}>{(row) => <span key={row.id}>{row.id}</span>}</VirtualList>)
  const colors = (element: Element) => getComputedStyle(element).getPropertyValue('scrollbar-color')
  const page = colors(document.documentElement)
  expect(page).toBeTruthy()
  expect(page).not.toBe('auto')
  expect(colors(screen.getByRole('list').parentElement!)).toBe(page)

  fireEvent.click(screen.getByRole('button', { name: i18n.t('Add subscription') }))
  render(<style>{pickerStyles}</style>)
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('Choose icon') }))
  const dialog = screen.getByRole('dialog')
  expect(colors(dialog.querySelector('form')!.parentElement!)).toBe(page)
  expect(colors(dialog.querySelector('.brand-grid')!)).toBe(page)
})

test('首次加载选图标样式时，列表中已有品牌图标的尺寸和缩放方式不变', () => {
  useAppStore.setState({
    icons: { catalog: createCatalog({ 'logos:spotify-icon': 'Spotify' }), catalogError: false },
  })
  const { container } = render(
    <>
      <style>{baseStyles}</style>
      <Brand kind="subscription" logo="logos:spotify-icon" />
      <Brand kind="subscription" logo="ios:cn:414478124" />
    </>,
  )
  const sizes = () =>
    Array.from(container.querySelectorAll('img'), (image) => {
      const style = getComputedStyle(image)
      return [style.width, style.height, style.objectFit]
    })
  const before = sizes()
  expect(before).toEqual([
    ['76%', '76%', 'contain'],
    ['100%', '100%', 'cover'],
  ])
  render(<style>{pickerStyles}</style>)
  expect(sizes()).toEqual(before)
})

test.each([false, true])('抽屉景深遵循减少动态效果设置（%s），关闭恢复页面', async (reduce) => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: reduce && query === '(prefers-reduced-motion: reduce)',
  }))
  try {
    renderEditor()
    const add = screen.getByRole('button', { name: i18n.t('Add subscription') })
    const page = add.parentElement!
    const original = page.style.cssText
    fireEvent.click(add)
    await waitFor(() => expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true))
    await new Promise(requestAnimationFrame)
    expect(page.style.transform).toBe(reduce ? '' : 'scale(0.94)')
    expect(page.style.overflow).toBe(reduce ? '' : 'hidden')
    expect(screen.getByRole('dialog').closest('[style*="scale"]')).toBeNull()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(page.style.cssText).toBe(original))
  } finally {
    vi.unstubAllGlobals()
  }
})

test('周期列表接收键盘操作，Escape 只关闭列表，再按一次才关闭抽屉', async () => {
  renderEditor()
  fireEvent.click(screen.getByRole('button', { name: i18n.t('Add subscription') }))
  const trigger = await screen.findByRole('combobox', { name: i18n.t('Billing cycle') })
  fireEvent.keyDown(trigger, { key: 'Enter' })
  await screen.findByRole('listbox')
  fireEvent.keyDown(trigger, { key: 'Escape' })
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(document.activeElement).toBe(trigger)
  fireEvent.keyDown(trigger, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('嵌套日期面板用方向键跨月移动，关闭后焦点留在抽屉的日期按钮', async () => {
  renderEditor()
  fireEvent.click(screen.getByRole('button', { name: i18n.t('Add subscription') }))
  const start = await screen.findByRole('button', { name: i18n.t('Start date') })
  start.focus()
  fireEvent.click(start)
  const current = screen.getByRole('button', { name: /^2028-01-01/ })
  expect(document.activeElement).toBe(current)
  fireEvent.keyDown(current, { key: 'ArrowLeft' })
  const previous = screen.getByRole('button', { name: /^2027-12-31/ })
  expect(document.activeElement).toBe(previous)
  fireEvent.keyDown(previous, { key: 'Escape' })
  expect(screen.getAllByRole('dialog')).toHaveLength(1)
  expect(document.activeElement).toBe(start)
})
