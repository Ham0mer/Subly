import { expect, test, vi } from 'vitest'
import { AuthOperationError, handleServerError, createServerError } from '../errors'
test('同一失败沿 cause 只提示一次，独立的同文案请求分别提示', () => {
  const notify = vi.fn()
  const first = createServerError({ error: 'Invalid input' })
  handleServerError(new Error('wrapper', { cause: first }), undefined, notify)
  handleServerError(first, undefined, notify)
  handleServerError(createServerError({ error: 'Invalid input' }), undefined, notify)
  expect(notify.mock.calls).toEqual([['Invalid input'], ['Invalid input']])
})
test('认证失败只显示安全提示，用户取消不弹提示', () => {
  const notify = vi.fn()
  handleServerError(
    new AuthOperationError('Sign in again', { cause: new Error('private input') }),
    undefined,
    notify,
  )
  handleServerError(new DOMException('Cancelled', 'AbortError'), undefined, notify)
  expect(notify.mock.calls).toEqual([['Sign in again']])
})
