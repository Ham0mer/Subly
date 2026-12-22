// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { AxiosError, AxiosHeaders } from 'axios'
import { api, createAppQueryClient } from '../../../lib/client'
import i18n from '../../../i18n'
import { Login } from '../Login'

const original = api.defaults.adapter
afterEach(async () => {
  cleanup()
  api.defaults.adapter = original
  localStorage.removeItem('subly.language')
  await i18n.changeLanguage('zh-CN')
})
function show(setup: boolean) {
  render(
    <QueryClientProvider client={createAppQueryClient()}>
      <Login setup={setup} />
    </QueryClientProvider>,
  )
}
test('密码错误显示在登录字段旁，表单保留可编辑状态', async () => {
  api.defaults.adapter = async (config) => {
    throw new AxiosError('private value', 'ERR_BAD_REQUEST', config, undefined, {
      data: { error: '密码错误' },
      status: 400,
      statusText: 'Bad request',
      headers: new AxiosHeaders(),
      config,
    })
  }
  show(false)
  const password = screen.getByLabelText('密码')
  fireEvent.change(password, { target: { value: 'sample-value' } })
  fireEvent.click(screen.getByRole('button', { name: '登录' }))
  const error = await screen.findByRole('alert')
  expect(error.textContent).toBe('密码错误')
  expect(password.getAttribute('aria-invalid')).toBe('true')
  expect(password.getAttribute('aria-describedby')).toBe(error.id)
})
test('首次设密时切换语言会更新校验信息，输入不会丢失', async () => {
  show(true)
  fireEvent.change(screen.getByLabelText('密码'), { target: { value: 'first-value' } })
  fireEvent.change(screen.getByLabelText('确认密码'), { target: { value: 'second-value' } })
  fireEvent.click(screen.getByRole('button', { name: '创建并进入' }))
  await screen.findByRole('alert')
  const language = screen.getByRole('combobox', { name: '界面语言' })
  fireEvent.click(language)
  const english = await screen.findByRole('option', { name: 'English' })
  await act(async () => fireEvent.click(english))
  expect(screen.getByRole('alert').textContent).toBe('Passwords do not match')
  expect((screen.getByLabelText('Confirm password') as HTMLInputElement).value).toBe('second-value')
  expect(document.documentElement.lang).toBe('en-US')
  expect(localStorage.getItem('subly.language')).toBe('en')
})
