import { ReminderFields } from './ReminderFields'
import { ChangePassword } from '../auth/ChangePassword'
import { fieldError } from '../../lib/field-error'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button, Input, Card } from 'animal-island-ui'
import { LogoutIcon, MailIcon } from 'naive-icons'
import { settingsSchema, type Settings as Prefs } from '../../lib/ledger/model.ts'
import {
  Field,
  OffsetInput,
  request,
  signOut,
  reload,
  flash,
  invalidForm,
  useLedger,
  useTask,
} from '../../components/Ledger'
import { LanguageSelect } from '../../components/LanguageSelect'
import { Backup } from './Backup'
import { ServicePanel } from './Services'
import { CurrencyRates } from './CurrencyRates'
export function Settings() {
  const { t } = useTranslation()
  const { data } = useLedger()
  const {
    watch,
    setError,
    formState: { errors },
    handleSubmit,
    setValues: patch,
  } = useForm<Prefs>({ defaultValues: data.settings, resolver: zodResolver(settingsSchema) })
  const v = watch()
  const { busy, run } = useTask()
  const save = (testMail = false) =>
    handleSubmit(
      (values) =>
        run(
          async () => {
            await request('settings', 'PUT', values)
            await reload()
            if (testMail) await request('test-email', 'POST')
            flash(testMail ? t('Test email sent') : t('Settings saved'))
          },
          fieldError(setError, ['name', 'timezone', 'email', 'time', 'subs', 'assets']),
        ),
      (errors) => {
        if (
          !errors.name &&
          !errors.email &&
          !errors.timezone &&
          !errors.time &&
          !errors.subs &&
          !errors.assets
        )
          invalidForm(errors)
      },
    )
  return (
    <div className="settings">
      <Card type="dashed" className="panel">
        <form className="fields" onSubmit={save()}>
          <h2 className="full">{t('Personal settings and reminders')}</h2>
          <Field title={t('Language')} wide>
            <LanguageSelect />
          </Field>
          <Field error={errors.name?.message} title={t('Nickname')}>
            <Input
              required
              maxLength={40}
              value={v.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </Field>
          <ReminderFields
            timezone={v.timezone}
            time={v.time}
            timeError={errors.time?.message}
            zoneError={errors.timezone?.message}
            patch={patch}
          />
          <Field error={errors.email?.message} title={t('Recipient email')}>
            <Input
              type="email"
              placeholder={t('Leave blank to disable email')}
              value={v.email}
              onChange={(e) => patch({ email: e.target.value })}
            />
          </Field>
          <Field
            error={
              errors.subs &&
              t(
                'Enter 0–365 days separated by commas. Use 0 for the due date or leave blank to disable reminders.',
              )
            }
            title={t('Subscription lead time')}
          >
            <OffsetInput value={v.subs} onChange={(subs) => patch({ subs })} />
          </Field>
          <Field
            error={
              errors.assets &&
              t(
                'Enter 0–365 days separated by commas. Use 0 for the due date or leave blank to disable reminders.',
              )
            }
            title={t('Asset lead time')}
          >
            <OffsetInput value={v.assets} onChange={(assets) => patch({ assets })} />
          </Field>
          <p className="full">
            {t(
              'Enter 0–365 days separated by commas. Use 0 for the due date or leave blank to disable reminders.',
            )}
          </p>
          <div className="full actions">
            {data.smtp ? (
              <Button
                size="small"
                disabled={!v.email || busy}
                icon={<MailIcon size={14} />}
                onClick={save(true)}
              >
                {t('Save and send test email')}{' '}
              </Button>
            ) : (
              <p>
                {t(
                  'In-app reminders are on. Set up email and push services under Notification channels.',
                )}
              </p>
            )}
          </div>
          <CurrencyRates settings={v} patch={patch} />
          <Button type="primary" className="full" htmlType="submit" disabled={busy} loading={busy}>
            {t('Save settings')}{' '}
          </Button>
        </form>
      </Card>
      <div className="column">
        <ServicePanel />
        <Backup />
        <ChangePassword />
        <Button
          danger
          icon={<LogoutIcon size={16} />}
          onClick={() =>
            run(async () => {
              await request('logout', 'POST')
              signOut()
            })
          }
        >
          {t('Sign out')}{' '}
        </Button>
      </div>
    </div>
  )
}
