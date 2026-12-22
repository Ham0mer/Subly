import { doc } from '../../plugins/openapi.ts'
import type { ApiPlugin, ById } from '../../types.ts'
import { noticeFilters, noticeUpdate, testChannel } from './schema.ts'
import { noticeService } from './service.ts'

export const notificationRoutes: ApiPlugin = async (app, { store }) => {
  const { getNotice, update, markAllRead, testEmail, testPush } = noticeService(store)
  app.get('/notices', doc('列出通知', { query: noticeFilters }), async (req) => {
    const { read } = noticeFilters.parse(req.query)
    return store.notices().filter((n) => !read || String(n.read) === read)
  })
  app.get<ById>('/notices/:id', doc('读取通知'), async (req) => getNotice(req.params.id))

  app.patch<ById>('/notices/:id', doc('更新已读状态', { body: noticeUpdate }), async (req) =>
    update(req.params.id, req.body),
  )
  app.post('/read', doc('全部标记为已读'), async () => markAllRead())
  app.post(
    '/admin/notifications/test',
    doc('测试已保存的通知渠道', { body: testChannel }),
    async (req) => {
      const { channel } = testChannel.parse(req.body)
      return channel === 'mail' ? testEmail() : testPush(channel)
    },
  )
  app.post('/test-email', doc('发送测试邮件'), async () => testEmail())
}
