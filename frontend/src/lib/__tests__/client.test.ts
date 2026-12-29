import { afterEach, expect, test, vi } from 'vitest'
import axios from 'axios'
import { api, queryClient, request } from '../client'
import i18n from '../../i18n'

const adapter = api.defaults.adapter
afterEach(() => {
  api.defaults.adapter = adapter
  queryClient.clear()
})

test('业务响应 success 为 false 时提交失败并保留公开原因', async () => {
  const { requireServerSuccess } = await import('../errors')
  expect(() => requireServerSuccess({ success: false, error: 'Invalid amount' })).toThrow(
    'Invalid amount',
  )
})
test('并发 GET 合并，同路径的写入始终单独提交', async () => {
  const send = vi.fn().mockResolvedValue({ status: 200, data: { ok: true } })
  api.defaults.adapter = send
  await Promise.all([
    request('session'),
    request('session'),
    request('session', 'POST'),
    request('session', 'POST'),
  ])
  expect(send).toHaveBeenCalledTimes(3)
})
test('账本刷新和已由调用方管理的查询不共用请求，取消不会影响其他请求', async () => {
  const controller = new AbortController()
  const send = vi.fn().mockResolvedValue({ status: 200, data: { ok: true } })
  api.defaults.adapter = send
  const cancelled = request('state', 'GET', undefined, { signal: controller.signal })
  const first = request('state', 'GET', undefined, { dedupe: false })
  const second = request('state', 'GET', undefined, { dedupe: false })
  controller.abort()
  await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' })
  expect(await Promise.all([first, second])).toEqual([{ ok: true }, { ok: true }])
  expect(send).toHaveBeenCalledTimes(3)
})
test('异常对象不会将请求配置和敏感字段带入错误消息', async () => {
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
})
