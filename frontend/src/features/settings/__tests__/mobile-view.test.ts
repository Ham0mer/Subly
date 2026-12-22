// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://nas.example.org:8443/?private=1#/settings"}
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import '../../../i18n'
import { MobileAccess } from '../MobileAccess'

afterEach(cleanup)

test('从 NAS 打开手机访问后，显示带标题的二维码和无参数的地址', async () => {
  render(createElement(MobileAccess))
  fireEvent.click(screen.getByText('手机访问'))
  expect(await screen.findByText('https://nas.example.org:8443/')).toBeTruthy()
  expect(screen.getByRole('img', { name: '扫码打开 Subly' })).toBeTruthy()
  expect(screen.queryByText(/private=1/)).toBeNull()
})
