import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { Input, Switch } from 'animal-island-ui'
import type { ServiceInfo } from '../../lib/ledger/services.ts'
import { Field } from '../../components/Ledger'
import { Credential } from './Credential'
export function MailSettings({ info }: { info: ServiceInfo }) {
  const { t } = useTranslation()

  const [clear, setClear] = useState(false)
  return (
    <>
      {info.smtpHost && (
        <label className="service-check">
          <Switch
            checked={clear}
            onChange={setClear}
            aria-label={t('Disable and clear email settings')}
          />
          {clear && <input type="hidden" name="clear" value="1" />}
          {t('Disable and clear email settings')}{' '}
        </label>
      )}
      {!clear && (
        <>
          <div className="service-server">
            <Field name="smtpHost" title={t('SMTP host')}>
              <Input
                required
                name="smtpHost"
                defaultValue={info.smtpHost}
                maxLength={253}
                placeholder="smtp.example.com"
              />
            </Field>
            <Field name="smtpPort" title={t('Port')}>
              <Input
                required
                name="smtpPort"
                type="number"
                min={1}
                max={65535}
                defaultValue={info.smtpPort}
              />
            </Field>
          </div>
          <Field name="smtpFrom" title={t('From address')}>
            <Input
              required
              name="smtpFrom"
              type="email"
              maxLength={320}
              defaultValue={info.smtpFrom}
              placeholder="name@example.com"
            />
          </Field>
          <Field name="smtpUser" title={t('Username')}>
            <Input
              name="smtpUser"
              autoComplete="off"
              maxLength={320}
              defaultValue={info.smtpUser}
              placeholder={t('Usually the sender address')}
            />
          </Field>
          <Credential title={t('App password or password')} name="smtpPass" configured={info.smtpPass} />
          <p>
            {t(
              'Port 465 uses TLS. Other ports use STARTTLS. Send a test email from Personal settings after saving.',
            )}
          </p>
        </>
      )}
    </>
  )
}
