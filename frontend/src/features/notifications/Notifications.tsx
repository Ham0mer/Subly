import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { Button, NoData, Tag, Badge, Card } from 'animal-island-ui'
import { local } from '../../lib/ledger/model.ts'
import { request, reload, useLedger, useTask } from '../../components/Ledger'
export function Notifications() {
  const { t } = useTranslation()

  const { data } = useLedger()
  const { busy, run } = useTask()
  const [unread, set] = useState(false)
  const rows = data.notices.filter((n) => !unread || !n.read)
  return (
    <Card type="dashed" className="panel">
      <div className="panel-head">
        <Button size="small" onClick={() => set(!unread)}>
          {unread ? t('Show all') : t('Unread only')}
        </Button>
        <Button
          size="small"
          type="primary"
          disabled={busy || !data.notices.some((n) => !n.read)}
          onClick={() =>
            run(async () => {
              await request('read', 'POST')
              await reload()
            })
          }
        >
          {t('Mark all as read')}{' '}
        </Button>
      </div>
      {rows.map((n) => {
        const when = local(new Date(n.created), data.settings.timezone)
        return (
          <div className="entry" key={n.key}>
            <div className="grow">
              <strong>
                {!n.read && <Badge dot className="mr-2" />}
                {n.title}
              </strong>
              <small>{n.message}</small>
              <small>
                {when.date} {when.time}
              </small>
            </div>
            <div className="flex flex-wrap justify-end gap-1">
              {n.mail === 'off' && !Object.values(n.push ?? {}).some((job) => job.status !== 'off') && (
                <Tag color="app-teal">{t('In-app only')}</Tag>
              )}
              {n.mail !== 'off' && (
                <Tag color={n.mail === 'failed' ? 'app-red' : 'app-teal'}>
                  {t({ pending: 'Email pending', failed: 'Email failed', sent: 'Email sent' }[n.mail])}
                  {n.attempts > 1 ? ' · ' + n.attempts + ' ' + t('attempts') : ''}
                </Tag>
              )}
              {(['bark', 'telegram', 'scmax'] as const).map((channel) => {
                const job = n.push?.[channel]
                if (!job || job.status === 'off') return null
                return (
                  <Tag key={channel} color={job.status === 'failed' ? 'app-red' : 'app-teal'}>
                    {{ bark: 'Bark', telegram: 'Telegram', scmax: 'SCMax' }[channel]} ·{' '}
                    {t({ sent: 'Sent', failed: 'Failed', pending: 'Pending' }[job.status])}
                    {job.attempts > 1 ? ' · ' + job.attempts + ' ' + t('attempts') : ''}
                  </Tag>
                )
              })}
            </div>
          </div>
        )
      })}
      {!rows.length && (
        <NoData
          title={unread ? t('No unread notifications') : t('No notifications yet')}
          description={t('Reminders and failed checks will appear here.')}
        />
      )}
    </Card>
  )
}
