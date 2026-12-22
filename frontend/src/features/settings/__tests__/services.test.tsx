import { ShieldCheckIcon } from 'naive-icons'
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { QueryClientProvider } from '@tanstack/react-query'
import i18n from '../../../i18n'
import { createAppQueryClient } from '../../../lib/client'
import { Field, TextArea } from '../../../components/Ledger'
import { Group } from '../ServiceGroup'
import { serviceSchema } from '../lib/service-schema'

afterEach(cleanup)

test('无效来源显示在字段下，访问变更取消后不写入，再次确认才提交', async () => {
  const save = vi.fn(async () => {})
  const client = createAppQueryClient()
  const title = i18n.t('Access security')
  render(
    <QueryClientProvider client={client}>
      <Group
        icon={ShieldCheckIcon}
        title={title}
        status=""
        busy={false}
        save={save}
        submit={(data) => ({ origins: [String(data.get('origins'))] })}
      >
        <Field title="Origin" name="origins">
          <TextArea aria-label="Origin" name="origins" />
        </Field>
      </Group>
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByText(title))
  const input = screen.getByRole('textbox', { name: 'Origin' })
  const submit = screen.getByRole('button', { name: i18n.t('Save {{section}}', { section: title }) })
  fireEvent.change(input, { target: { value: 'https://app.example.com/path' } })
  fireEvent.click(submit)
  expect((await screen.findByRole('alert')).textContent).toBe(
    i18n.t('Enter a full HTTP(S) origin without a path or wildcard.'),
  )
  expect(save).not.toHaveBeenCalled()
  fireEvent.change(input, { target: { value: 'https://app.example.com' } })
  fireEvent.click(submit)
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('Cancel') }))
  expect(save).not.toHaveBeenCalled()
  fireEvent.click(submit)
  fireEvent.click(await screen.findByRole('button', { name: i18n.t('Confirm changes') }))
  await vi.waitFor(() =>
    expect(save).toHaveBeenCalledExactlyOnceWith({ origins: ['https://app.example.com'] }),
  )
  client.clear()
})

test('拦截权限相同的密钥和缺少 HTTPS 的跨站设置，允许显式清除凭据', () => {
  const text = 'x'.repeat(32)
  expect(serviceSchema.safeParse({ readKey: text, writeKey: text }).success).toBe(false)
  expect(serviceSchema.safeParse({ readKey: null }).success).toBe(true)
  expect(
    serviceSchema.safeParse({ sameSite: 'none', secure: false, origins: ['https://app.example.org'] })
      .success,
  ).toBe(false)
})
