import { expect, test, vi } from 'vitest'
import axios from 'axios'
import { request } from '../client'
import i18n from '../../i18n'
test('业务响应 success 为 false 时提交失败并保留公开原因', async () => {
  const { requireServerSuccess } = await import('../errors')
  expect(() => requireServerSuccess({ success: false, error: 'Invalid amount' })).toThrow(
    'Invalid amount',
  )
})
test('并发 GET 合并，同路径的写入始终单独提交', async () => {
  const send = vi.fn().mockResolvedValue({ status: 200, data: { ok: true } })
  const { api } = await import('../client')
  const originalAdapter = api.defaults.adapter
  try {
    api.defaults.adapter = send
    await Promise.all([
      request('session'),
      request('session'),
      request('session', 'POST'),
      request('session', 'POST'),
    ])
    expect(send).toHaveBeenCalledTimes(3)
  } finally {
    api.defaults.adapter = originalAdapter
  }
})
test('异常对象不会将请求配置和敏感字段带入错误消息', async () => {
  const { api } = await import('../client')
  const originalAdapter = api.defaults.adapter
  try {
    api.defaults.adapter = () =>
      Promise.reject(
        new axios.AxiosError('private input', 'ERR_NETWORK', {
          headers: new axios.AxiosHeaders(),
          data: 'private input',
        }),
      )
    const error = await request('settings', 'PUT', {}).catch((failure: unknown) => failure)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toBe(i18n.t('Network unavailable'))
    expect(error).not.toHaveProperty('config')
  } finally {
    api.defaults.adapter = originalAdapter
  }
})
