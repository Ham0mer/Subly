import { lazy, Suspense, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useTranslation } from 'react-i18next'
import { Button, Input, Card, SkeletonButton } from 'animal-island-ui'
import { DownloadIcon, UploadIcon } from 'naive-icons'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Field, flash, request, signOut, useTask } from '../../components/Ledger'
import { LoadingRegion } from '../../components/Skeletons'
import { fieldError } from '../../lib/field-error'
import { useFormats } from '../../lib/format'
import { interfaceLanguage, type Language } from '../../i18n/languages'
import { usePreferences } from '../../stores/preferences'
import { backupFile, backupForm, fileLimit, type BackupPreview } from './lib/backup-schema'
import { MobileAccess } from './MobileAccess'

// Upload includes the progress artwork, so load it only when importing.
const Upload = lazy(() => import('animal-island-ui').then(({ Upload }) => ({ default: Upload })))
const fields = {
  password: 'Sign-in password on this server',
  passphrase: 'Backup passphrase',
  repeat: 'Repeat backup passphrase',
}
function download(data: unknown) {
  const link = document.createElement('a')
  link.download = 'subly-' + new Date().toISOString().slice(0, 10) + '.backup.json'
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
export function Backup() {
  const { t, i18n } = useTranslation()
  const { number } = useFormats()
  const { run, busy } = useTask()
  const [file, choose] = useState<File>()
  const [preview, setPreview] = useState<BackupPreview>()
  const [confirm, ask] = useState(false)
  const { control, handleSubmit, reset, watch, setError } = useForm({
    resolver: zodResolver(backupForm),
    defaultValues: { password: '', passphrase: '', repeat: '', importing: false },
  })
  const importing = watch('importing')
  function clear(importing: boolean) {
    reset({ password: '', passphrase: '', repeat: '', importing })
    choose(undefined)
    setPreview(undefined)
    ask(false)
  }
  const submit = handleSubmit(({ password, passphrase }) =>
    run(
      async () => {
        if (importing) {
          if (!file) return
          const parsed = backupFile.safeParse(
            await file
              .text()
              .then((text) => JSON.parse(text))
              .catch(() => null),
          )
          if (!parsed.success) throw new Error(t('Choose a valid encrypted Subly backup.'))
          const result = await request<BackupPreview>('admin/backup/preview', 'POST', {
            password,
            passphrase,
            file: parsed.data,
          })
          clear(true)
          setPreview(result)
        } else {
          const device = {
            ios: usePreferences.getState().ios,
            language: interfaceLanguage(i18n.resolvedLanguage || i18n.language),
          }
          const result = await request('admin/backup/export', 'POST', { password, passphrase, device })
          download(backupFile.parse(result))
          clear(false)
          flash(t('Encrypted backup downloaded'))
        }
      },
      fieldError(setError, ['password', 'passphrase']),
    ),
  )
  function restore() {
    if (!preview) return
    const { token } = preview
    void run(async () => {
      try {
        const { device } = await request<{ device: { language: Language; ios: boolean } }>(
          'admin/backup/restore',
          'POST',
          { token, confirm: true },
        )
        const preferences = usePreferences.getState()
        preferences.toggleIOS(device.ios)
        preferences.setLanguage(device.language)
        flash(t('Backup restored. Sign in using this device’s original password.'))
        signOut()
      } finally {
        clear(true)
      }
    })
  }
  return (
    <Card type="dashed" className="panel">
      <h2>{t('Data and backups')}</h2>
      <p>
        {t(
          'Includes items, payments, notices, rates, preferences and service credentials. Your sign-in password is excluded.',
        )}
      </p>
      {!preview && (
        <>
          <div className="actions my-3">
            <Button
              icon={<DownloadIcon size={16} />}
              size="small"
              aria-pressed={!importing}
              type={!importing ? 'primary' : 'default'}
              disabled={busy}
              onClick={() => clear(false)}
            >
              {t('Export')}
            </Button>
            <Button
              icon={<UploadIcon size={16} />}
              size="small"
              aria-pressed={importing}
              type={importing ? 'primary' : 'default'}
              disabled={busy}
              onClick={() => clear(true)}
            >
              {t('Import')}
            </Button>
          </div>
          <form className="grid w-full min-w-0 gap-3" onSubmit={submit}>
            {importing && (
              <div className="grid gap-1">
                <Suspense
                  fallback={
                    <LoadingRegion>
                      <SkeletonButton size="large" />
                    </LoadingRegion>
                  }
                >
                  <Upload
                    accept=".json"
                    disabled={busy}
                    maxCount={1}
                    showUploadList={false}
                    beforeUpload={(selected) => {
                      if (selected.size > fileLimit) {
                        choose(undefined)
                        flash(t('Choose a backup smaller than 32 MB.'), true)
                      } else choose(selected)
                      return false
                    }}
                  >
                    <Button disabled={busy}>{t('Choose backup file')}</Button>
                  </Upload>
                </Suspense>
                <small className="break-all">{file?.name || t('Encrypted Subly backup (.json)')}</small>
              </div>
            )}
            <input hidden value="Subly" readOnly autoComplete="username" />
            {(['password', 'passphrase', 'repeat'] as const).map((name) =>
              importing && name === 'repeat' ? null : (
                <Controller
                  key={name}
                  control={control}
                  name={name}
                  render={({ field, fieldState }) => (
                    <Field title={t(fields[name])} error={fieldState.error?.message}>
                      <Input
                        {...field}
                        required
                        type="password"
                        maxLength={name === 'password' ? 128 : 256}
                        aria-label={t(fields[name])}
                        aria-invalid={fieldState.invalid}
                        autoComplete={name === 'password' ? 'current-password' : 'new-password'}
                        placeholder={
                          name === 'password' ? t('Current password') : t('At least 10 characters')
                        }
                      />
                    </Field>
                  )}
                />
              ),
            )}
            {!importing && (
              <small>{t('Keep this separate passphrase safe. It cannot be recovered.')}</small>
            )}
            <Button
              type="primary"
              htmlType="submit"
              disabled={busy || (importing && !file)}
              loading={busy}
            >
              {importing ? t('Preview import') : t('Export encrypted backup')}
            </Button>
          </form>
        </>
      )}
      {preview && (
        <div className="grid w-full min-w-0 gap-2 my-3" role="status">
          <h3>
            {t('Import preview')} · {preview.created.slice(0, 10)}
          </h3>
          <p>
            {t('{{items}} items · {{payments}} payments · {{notices}} notices', {
              items: number(preview.items),
              payments: number(preview.payments),
              notices: number(preview.notices),
            })}
          </p>
          <p>
            {t('{{manual}} manual rates · {{automatic}} automatic rates · {{keys}} API keys', {
              manual: number(preview.manualRates),
              automatic: number(preview.automaticRates),
              keys: number(preview.apiKeys),
            })}
          </p>
          <p>
            {t('Notification channels')} · {preview.channels.join(', ') || t('Not configured')}
          </p>
          <p className="break-all">
            {t('Allowed frontend origins')} · {preview.origins.join(', ') || t('Same origin only')}
          </p>
          {preview.secure && <p className="warning">{t('This backup requires HTTPS for sign-in.')}</p>}
          <p>
            {t(
              'Review access settings and credentials. Only restore a trusted backup. Preview expires in five minutes.',
            )}
          </p>
          <div className="actions">
            <Button disabled={busy} onClick={() => clear(true)}>
              {t('Cancel')}
            </Button>
            <Button danger disabled={busy} onClick={() => ask(true)}>
              {t('Replace current ledger')}
            </Button>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        title={t('Replace current ledger')}
        message={t(
          'All records, service credentials and access settings will be replaced. All sessions will end. Keep the current sign-in password and continue?',
        )}
        confirmLabel={t('Confirm replacement')}
        busy={busy}
        onCancel={() => ask(false)}
        onConfirm={restore}
      />
      <MobileAccess />
    </Card>
  )
}
