import { lazy, Suspense } from 'react'
import { Controller } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button, Input, Card, SkeletonButton, Tag } from 'animal-island-ui'
import { DownloadIcon, UploadIcon } from 'naive-icons'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Field } from '../../components/Ledger'
import { LoadingRegion } from '../../components/Skeletons'
import { useFormats } from '../../lib/format'
import { useBackup } from './hooks/useBackup'
import { MobileAccess } from './MobileAccess'

// Upload includes the progress artwork, so load it only when importing.
const Upload = lazy(() => import('animal-island-ui').then(({ Upload }) => ({ default: Upload })))
const fields = {
  password: 'Sign-in password on this server',
  passphrase: 'Backup passphrase',
  repeat: 'Repeat backup passphrase',
}
export function Backup() {
  const { t } = useTranslation()
  const { number } = useFormats()
  const { state, busy, control, start, chooseFile, submit, confirm, restore } = useBackup()
  const importing = state.step === 'import'
  const preview = 'preview' in state ? state.preview : undefined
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
              onClick={() => start('export')}
            >
              {t('Export')}
            </Button>
            <Button
              icon={<UploadIcon size={16} />}
              size="small"
              aria-pressed={importing}
              type={importing ? 'primary' : 'default'}
              disabled={busy}
              onClick={() => start('import')}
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
                    aria-label={t('Choose backup file')}
                    disabled={busy}
                    maxCount={1}
                    showUploadList={false}
                    beforeUpload={chooseFile}
                  >
                    <Tag
                      size="large"
                      color="app-teal"
                      disabled={busy}
                      className="pointer-events-none min-h-10"
                    >
                      <UploadIcon aria-hidden size={16} /> {t('Choose backup file')}
                    </Tag>
                  </Upload>
                </Suspense>
                <small className="break-all">
                  {state.file?.name || t('Encrypted Subly backup (.json)')}
                </small>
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
              disabled={busy || (importing && !state.file)}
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
            <Button disabled={busy} onClick={() => start('import')}>
              {t('Cancel')}
            </Button>
            <Button danger disabled={busy} onClick={() => confirm(true)}>
              {t('Replace current ledger')}
            </Button>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={state.step === 'confirm'}
        title={t('Replace current ledger')}
        message={t(
          'All records, service credentials and access settings will be replaced. All sessions will end. Keep the current sign-in password and continue?',
        )}
        confirmLabel={t('Confirm replacement')}
        busy={busy}
        onCancel={() => confirm(false)}
        onConfirm={restore}
      />
      <MobileAccess />
    </Card>
  )
}
