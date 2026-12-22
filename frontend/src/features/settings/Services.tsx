import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, Switch, Input, Card } from 'animal-island-ui'
import {
  ArrowLeftRightIcon,
  KeyIcon,
  MailIcon,
  ShieldCheckIcon,
  BellIcon,
  MessageCircleIcon,
  SendIcon,
} from 'naive-icons'
import type { PushChannel } from '../../lib/ledger/model.ts'
import type { SecretName, ServiceInfo, ServicePatch } from '../../lib/ledger/services.ts'
import {
  Field,
  TextArea,
  Select,
  flash,
  reload,
  request,
  useTask,
  useLedger,
} from '../../components/Ledger'
import { LoadingRegion, RowPlaceholders } from '../../components/Skeletons'
import { Credential } from './Credential'
import { Group } from './ServiceGroup'
import { MailSettings } from './MailSettings'
import '../../styles/services.css'
function secret(values: FormData, name: SecretName) {
  if (values.has(name + 'Remove')) return null
  return String(values.get(name) || '') || undefined
}

const channelFields = [
  { channel: 'bark', title: 'Bark', label: 'Bark device key', name: 'barkKey', icon: BellIcon },
  {
    channel: 'telegram',
    title: 'Telegram',
    label: 'Telegram bot token',
    name: 'telegramToken',
    icon: SendIcon,
  },
  {
    channel: 'scmax',
    title: 'ServerChan Max (SCMax)',
    label: 'SendKey (scx-…)',
    name: 'scmaxKey',
    icon: MessageCircleIcon,
  },
] as const

function ChannelControls({
  channel,
  enabled,
  ready,
}: {
  channel: PushChannel | 'mail'
  enabled: boolean
  ready: boolean
}) {
  const { t } = useTranslation()
  const [active, setActive] = useState(enabled)
  const { busy, run } = useTask()
  return (
    <>
      <label className="service-check">
        <Switch checked={active} aria-label={t('Send reminders')} onChange={setActive} />
        {t('Send reminders')}
      </label>
      {active && <input type="hidden" name="enabled" value="1" />}
      <Button
        size="small"
        loading={busy}
        disabled={!ready || busy}
        onClick={() =>
          run(async () => {
            await request('admin/notifications/test', 'POST', { channel })
            flash(t('Test notification sent'))
          })
        }
      >
        {t('Test saved configuration')}
      </Button>
    </>
  )
}
function AccessOptions({ info }: { info: ServiceInfo }) {
  const { t } = useTranslation()
  const [secure, setSecure] = useState(info.secure)
  const [policy, setPolicy] = useState<string>(info.sameSite)
  return (
    <>
      <label className="service-check">
        <Switch checked={secure} aria-label={t('Send cookies over HTTPS only')} onChange={setSecure} />
        {t('Send cookies over HTTPS only')}
      </label>
      {secure && <input type="hidden" name="secure" value="1" />}
      <Field title={t('Cookie SameSite policy')} name="sameSite">
        <Select
          label={t('Cookie SameSite policy')}
          options={{ strict: t('Strict'), none: t('Allow cross-site (None)') }}
          value={policy}
          onChange={setPolicy}
        />
        <input type="hidden" name="sameSite" value={policy} />
      </Field>
    </>
  )
}
export function ServicePanel() {
  const { t } = useTranslation()

  const [busy, setBusy] = useState(false)
  const client = useQueryClient()
  const key = ['admin', 'config'] as const
  const {
    data: info,
    error,
    refetch,
  } = useQuery({
    queryKey: key,
    meta: { errorToast: false },
    queryFn: ({ signal }) => request<ServiceInfo>('admin/config', 'GET', undefined, signal),
    gcTime: 0,
  })
  async function save(patch: ServicePatch) {
    setBusy(true)
    try {
      client.setQueryData(key, await request<ServiceInfo>('admin/config', 'PATCH', patch))
      void reload().catch(() => flash(t('Saved. Refresh to see the latest status.'), true))
    } finally {
      setBusy(false)
    }
  }
  function keyStatus() {
    if (info?.readKey && info.writeKey) return t('Both configured')
    if (info?.readKey) return t('Read only')
    if (info?.writeKey) return t('Read and write')
    return t('Not configured')
  }
  const { data } = useLedger()
  const status = (configured: boolean, enabled: boolean) => {
    if (!configured) return t('Not configured')
    return enabled ? t('Configured') : t('Paused')
  }
  const props = { busy, save }
  return (
    <Card type="dashed" className="panel services">
      <h2>{t('Notification channels')}</h2>
      {error && <Button onClick={() => void refetch()}>{t('Could not load. Retry')}</Button>}
      {!error && !info && (
        <LoadingRegion label={t('Loading settings…')}>
          <RowPlaceholders count={7} />
        </LoadingRegion>
      )}
      {info && (
        <>
          <p>{t('Passwords and keys cannot be viewed after saving.')}</p>
          <Group
            {...props}
            icon={MailIcon}
            title={t('Email service')}
            status={status(!!info.smtpHost && !!data.settings.email, info.mailEnabled)}
            submit={(values) =>
              values.has('clear')
                ? { smtpHost: '', smtpPort: 465, smtpFrom: '', smtpUser: '', smtpPass: null }
                : {
                    mailEnabled: values.has('enabled'),
                    smtpHost: String(values.get('smtpHost')),
                    smtpPort: Number(values.get('smtpPort')),
                    smtpUser: String(values.get('smtpUser')),
                    smtpFrom: String(values.get('smtpFrom')),
                    smtpPass: secret(values, 'smtpPass'),
                  }
            }
          >
            <MailSettings info={info} />
            <p>
              {t('Recipient email')} ·{' '}
              {data.settings.email || t('Set the recipient under Personal settings.')}
            </p>
            <ChannelControls
              channel="mail"
              enabled={info.mailEnabled}
              ready={!!info.smtpHost && !!data.settings.email}
            />
          </Group>
          {channelFields.map(({ channel, title, name, label, icon }) => {
            const enabled = info[`${channel}Enabled`]
            return (
              <Group
                {...props}
                key={channel}
                title={t(title)}
                icon={icon}
                status={status(info[name], enabled)}
                submit={(values) => ({
                  [name]: secret(values, name),
                  [`${channel}Enabled`]: values.has('enabled'),
                  ...(channel === 'telegram'
                    ? { telegramChat: String(values.get('telegramChat') || '') }
                    : {}),
                })}
              >
                <Credential name={name} configured={info[name]} title={t(label)} />
                {channel === 'bark' && (
                  <p>{t('Use the device key from api.day.app, without the URL.')}</p>
                )}
                {channel === 'telegram' && (
                  <Field name="telegramChat" title={t('Chat ID or @channel')}>
                    <Input
                      name="telegramChat"
                      maxLength={100}
                      defaultValue={info.telegramChat}
                      placeholder="-1001234567890"
                    />
                  </Field>
                )}
                <ChannelControls channel={channel} enabled={enabled} ready={info[name]} />
              </Group>
            )
          })}
          <h2>{t('Services and security')}</h2>
          <Group
            {...props}
            icon={ArrowLeftRightIcon}
            title={t('Automatic rates')}
            status={info.exchangeKey ? t('Configured') : t('Not configured')}
            submit={(values) => ({ exchangeKey: secret(values, 'exchangeKey') })}
          >
            <Credential
              title="exchangerate.dev API Key"
              name="exchangeKey"
              configured={info.exchangeKey}
            />
            <p>
              {t(
                'CNY rates update at midnight in the ledger time zone. Update manually under CNY conversion after saving.',
              )}
            </p>
          </Group>
          <Group
            {...props}
            icon={KeyIcon}
            title={t('API keys')}
            status={keyStatus()}
            submit={(values) => ({
              readKey: secret(values, 'readKey'),
              writeKey: secret(values, 'writeKey'),
            })}
          >
            <p>
              {t(
                'Read-only keys can export the ledger. Write keys can also edit and delete records. Use different random keys of 32–256 characters and copy them before saving.',
              )}{' '}
            </p>
            <Credential title={t('Read-only key')} name="readKey" configured={info.readKey} />
            <Credential title={t('Read/write key')} name="writeKey" configured={info.writeKey} />
          </Group>
          <Group
            {...props}
            icon={ShieldCheckIcon}
            title={t('Access security')}
            status={
              info.origins.length
                ? t(
                    info.origins.length === 1 ? '{{count}} origin allowed' : '{{count}} origins allowed',
                    { count: info.origins.length },
                  )
                : t('Same origin only')
            }
            submit={(values) => ({
              secure: values.has('secure'),
              sameSite: values.get('sameSite') === 'none' ? 'none' : 'strict',
              origins: String(values.get('origins'))
                .split(/[,，\n]/)
                .map((v) => v.trim())
                .filter(Boolean),
            })}
          >
            <Field name="origins" title={t('Allowed frontend origins')}>
              <TextArea
                name="origins"
                rows={3}
                defaultValue={info.origins.join('\n')}
                placeholder="https://app.example.com"
              />
              <small>
                {t('One full origin per line without paths. Leave empty for same-origin access.')}
              </small>
            </Field>
            <AccessOptions info={info} />
            <p>
              {t(
                'Verify HTTPS before enabling secure cookies. Cross-site login also requires an allowed frontend origin. Changing cookie settings signs out other devices.',
              )}{' '}
            </p>
          </Group>
        </>
      )}
    </Card>
  )
}
