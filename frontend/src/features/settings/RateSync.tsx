import { useTranslation } from 'react-i18next'
import { Button, Card } from 'animal-island-ui'
import { RefreshIcon } from 'naive-icons'
import { local, type ExchangeStatus } from '../../lib/ledger/model.ts'
import { RateSource, request, reload, flash, useLedger, useTask } from '../../components/Ledger'
export function RateSync() {
  const { t } = useTranslation()

  const {
    data: { fx, settings },
  } = useLedger()
  const { busy, run } = useTask()
  const when = (time: number | string) => {
    const { date, time: hour } = local(new Date(time), settings.timezone)
    return date + ' ' + hour
  }
  function status() {
    if (fx?.invalidKey) return t('Updates stopped')
    if (fx?.configured) return t('Daily at 00:00 ({{zone}})', { zone: settings.timezone })
    return fx?.syncedAt ? t('Last cached rates') : t('Manual rate')
  }
  const update = () =>
    run(async () => {
      const result = await request<ExchangeStatus>('rates/refresh', 'POST')
      await reload()
      flash(result.error || t('CNY conversion updated'), !!result.error)
    })
  return (
    <Card pattern="app-teal" className="full rate-sync">
      <div className="actions">
        <div className="grow">
          <strong>{t('CNY conversion')}</strong>
          <p>
            <RateSource /> · {status()}
          </p>
        </div>
        {fx?.configured && (
          <Button
            size="small"
            icon={<RefreshIcon size={14} />}
            disabled={busy || fx.invalidKey || fx.refreshing || (fx.retryAt || 0) > Date.now()}
            loading={busy || fx.refreshing}
            onClick={update}
          >
            {t('Update now')}{' '}
          </Button>
        )}
      </div>
      {!fx?.configured && (
        <p>
          {t(
            'Enter your key under Services and security → Automatic rates for daily updates at midnight.',
          )}
        </p>
      )}
      {fx?.syncedAt && (
        <p>
          {t('Last synced')} {when(fx.syncedAt)}
          {fx.observedAt ? ' ' + t('· As of') + ' ' + when(fx.observedAt) : ''}
          {fx.delayedMinutes ? ' ' + t('· Delay') + ' ' + fx.delayedMinutes + ' ' + t('min') : ''}
        </p>
      )}
      {fx?.configured && fx.error && (
        <p className="warning" role="status">
          {fx.error}
          {fx.syncedAt ? ' ' + t('Previous rates retained.') : ''}
        </p>
      )}
    </Card>
  )
}
