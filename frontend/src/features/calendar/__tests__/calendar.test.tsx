// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { useAppStore } from '../../../components/Ledger'
import { blank, defaults } from '../../../lib/ledger/model.ts'
import i18n from '../../../i18n'
import { Calendar } from '../Calendar'

afterEach(async () => {
  cleanup()
  useAppStore.setState(useAppStore.getInitialState(), true)
  await i18n.changeLanguage('zh-CN')
})

test('续费日历以账本日期和周一开头，能跨月选择并在切换语言后返回今天', async () => {
  await i18n.changeLanguage('zh-CN')
  const item = {
    ...blank('subscription', '2028-02-29'),
    id: 'music',
    name: 'Music',
    amount: 30,
    due: '2028-02-29',
  }
  useAppStore.setState({
    session: {
      status: 'ready',
      today: '2028-02-29',
      hour: 9,
      data: { settings: defaults, items: [item], payments: [], notices: [], smtp: false },
    },
  })
  render(<Calendar />)
  const cell = (name: RegExp) => screen.getByRole('gridcell', { name })
  const leap = cell(/2028-02-29.*1 项.*Music/)
  expect(leap.getAttribute('aria-current')).toBe('date')
  expect(screen.getAllByRole('columnheader')[0].textContent).toBe('一')
  expect(screen.getByRole('button', { name: /Music/ })).toBeTruthy()
  fireEvent.keyDown(leap, { key: 'ArrowRight' })
  const march = cell(/2028-03-01/)
  expect(document.activeElement).toBe(march)
  fireEvent.keyDown(march, { key: 'Enter' })
  expect(screen.getByRole('heading').textContent).toContain('2028-03-01')
  await act(() => i18n.changeLanguage('en'))
  expect(screen.getByRole('grid', { name: 'March 2028' })).toBeTruthy()
  expect(screen.getAllByRole('columnheader')[0].textContent).toBe('Mon')
  fireEvent.click(screen.getByRole('button', { name: 'Today' }))
  expect(screen.getByRole('heading').textContent).toContain('2028-02-29')
  await act(() => i18n.changeLanguage('zh-TW'))
  fireEvent.click(screen.getByRole('button', { name: i18n.t('Next month') }))
  expect(screen.getByRole('heading').textContent).toContain('2028-03-01')
})
