import { isCancel } from 'axios'
import { isCancelledError } from '@tanstack/react-query'
import { notificationOpen } from 'animal-island-ui'
import i18n from '../i18n'

export class AuthOperationError extends Error {}
export class ServerError extends Error {
  code?: string
  field?: string
}
type Failure = {
  error?: unknown
  message?: unknown
  requestId?: unknown
  code?: unknown
  field?: unknown
}
const handled = new WeakSet<Error>()
const messages: Record<string, string> = {
  备份口令错误或备份文件无效: 'Incorrect passphrase or invalid backup file.',
  '账本已发生变化，请重新预览': 'The ledger has changed. Preview the backup again.',
  请重新预览备份: 'Preview the backup again.',
  备份操作进行中: 'Another backup operation is in progress.',
  账本数据未通过备份校验: 'The ledger failed backup validation.',
  备份超过网页导入大小限制: 'Backup exceeds the web import limit.',
  '测试通知发送失败，请检查渠道配置和网络': 'Test failed. Check the channel settings and network.',
  '请填写 Telegram 会话 ID': 'Enter a numeric chat ID or @channel.',
  备份口令必须与登录密码不同: 'Use a different passphrase from your sign-in password.',

  '请填写完整的 HTTP(S) 来源，不含路径或通配符':
    'Enter a full HTTP(S) origin without a path or wildcard.',
  '跨站 Cookie 需要 HTTPS 和显式配置的前端来源':
    'Cross-site cookies require HTTPS and an allowed origin.',
  'API 密钥需为 32–256 位可见 ASCII 字符，不含空格':
    'API keys must contain 32–256 visible ASCII characters without spaces.',
  汇率密钥不能包含空格或换行: 'Rate keys cannot contain spaces or line breaks.',
  '请填写邮件服务器主机名，不含协议和端口': 'Enter the SMTP host without a protocol or port.',
  '使用密码时需填写 SMTP 用户': 'Enter the SMTP username when using a password.',
  请同时填写邮件服务器和发件邮箱: 'Enter both the SMTP host and the sender address.',
  请填写邮件服务器: 'Enter the SMTP host.',
  '变更邮件服务器或账号时，请重新输入或移除授权码':
    'Re-enter or remove the app password after changing the server or account.',
  只读和读写密钥必须不同: 'Please use different API keys.',
  请先保存通知渠道配置: 'Save the channel settings first.',
  请检查原币金额的小数位数: 'Check the decimal places for this currency.',
  请保留账本中使用的币种汇率: 'Keep rates for currencies used by your items.',
  密码错误: 'Invalid password',
  原密码错误: 'Incorrect current password',
  请重新登录: 'Please sign in again',
  请填写扣费日期或有效期: 'Check the billing date or expiry date.',
  下次续费日须晚于起始日期: 'Next renewal must be after the start date.',
  仅非试用的周期订阅支持起始日期: 'Start dates apply only to recurring subscriptions outside a trial.',
  请填写检测域名或到期日: 'Enter a domain or an expiry date.',
}
export function localMessage(message: string): string {
  return Object.hasOwn(messages, message) ? i18n.t(messages[message]) : message
}
export function createServerError(
  response: unknown,
  fallbackMessage = i18n.t('Request failed'),
  status = 0,
): ServerError {
  const data: Failure = response && typeof response === 'object' ? response : {}
  const message = typeof data.error === 'string' ? data.error : data.message
  const detail = typeof message === 'string' && message ? message : fallbackMessage
  const path = detail.match(/^请检查输入：([a-zA-Z0-9_.]+) /)?.[1]
  const reason = path ? detail.slice(detail.indexOf(' ') + 1) : detail
  const ref = status >= 500 && typeof data.requestId === 'string' ? ' · ' + data.requestId : ''
  const error = new ServerError(localMessage(reason) + ref)
  if (typeof data.code === 'string') error.code = data.code
  if (typeof data.field === 'string') error.field = data.field
  else if (path) error.field = path
  else if (detail === '备份口令错误或备份文件无效') error.field = 'passphrase'
  else if (detail === '密码错误') error.field = 'password'
  else if (detail === '原密码错误') error.field = 'current'
  return error
}
export function requireServerSuccess<T>(data: T): T {
  if (data && typeof data === 'object' && 'success' in data && data.success === false)
    throw createServerError(data)
  return data
}
export function flash(message: string, error = false): void {
  notificationOpen({ message, type: error ? 'error' : 'success', duration: error ? 5 : 2.4 })
}
export function handleServerError(
  error: unknown,
  fallbackMessage = i18n.t('Request failed'),
  notify: (message: string) => void = (message) => flash(message, true),
): void {
  let cause = error
  let message = fallbackMessage
  const chain = new Set<Error>()
  while (cause instanceof Error && !chain.has(cause)) {
    if (isCancel(cause) || isCancelledError(cause) || cause.name === 'AbortError' || handled.has(cause))
      return
    chain.add(cause)
    if (cause instanceof AuthOperationError) {
      message = cause.message
      break
    }
    if (cause instanceof ServerError) message = cause.message
    else if (cause === error && cause.name === 'Error') message = cause.message || message
    cause = cause.cause
  }
  for (const step of chain) handled.add(step)
  notify(message)
}
