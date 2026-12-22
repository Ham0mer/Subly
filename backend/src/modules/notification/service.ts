import { services } from '../../config/services.ts'
import type { PushChannel } from '../../domain/model.ts'
import { configured, push } from './push.ts'
import type { Store } from '../../database/store.ts'
import { Problem } from '../../errors.ts'
import { smtpReady, send } from './reminders.ts'
import { noticeUpdate } from './schema.ts'

export function noticeService(store: Store) {
  function getNotice(id: string) {
    const notice = store.notice(id)
    if (!notice) throw new Problem('通知不存在', 404)
    return notice
  }

  function update(id: string, body: unknown) {
    const notice = {
      ...getNotice(id),
      ...noticeUpdate.parse(body),
    }
    store.notify(notice)
    return notice
  }
  function markAllRead() {
    store.sqlite.transaction(() => {
      for (const n of store.notices()) if (!n.read) store.notify({ ...n, read: true })
    })()
    return { ok: true }
  }
  async function testEmail() {
    const { email } = store.settings()
    if (!smtpReady(store) || !email) throw new Problem('请先配置 SMTP 和收件邮箱')
    try {
      await send(store, email, 'Subly 邮件测试', '邮件配置正常，续费提醒将发送至此邮箱。')
    } catch {
      throw new Problem('邮件发送失败，请检查 SMTP 配置', 502)
    }
    return { ok: true }
  }
  async function testPush(channel: PushChannel, request: typeof fetch = fetch) {
    const config = services(store)
    if (!configured(config, channel)) throw new Problem('请先保存通知渠道配置')
    try {
      await push(config, channel, 'Subly 通知测试', '通知渠道配置正常。', request)
    } catch {
      throw new Problem('测试通知发送失败，请检查渠道配置和网络', 502)
    }
    return { ok: true }
  }
  return { getNotice, update, markAllRead, testEmail, testPush }
}
