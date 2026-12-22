import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Input, Button, Card } from 'animal-island-ui'
import { Field, request, useTask, signOut } from '../../components/Ledger'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { fieldError } from '../../lib/field-error'
import { passwordSchema, type PasswordFields } from './lib/schema'

export function ChangePassword() {
  const { t } = useTranslation()
  const { busy, run } = useTask()
  const [confirm, ask] = useState(false)
  const { control, handleSubmit, setError } = useForm<PasswordFields>({
    defaultValues: { current: '', password: '' },
    resolver: zodResolver(passwordSchema),
  })
  const submit = handleSubmit((values) => {
    ask(false)
    return run(
      async () => {
        await request('password', 'PUT', values)
        signOut()
      },
      fieldError(setError, ['current', 'password']),
    )
  })
  return (
    <>
      <Card type="dashed" className="panel">
        <form className="fields" onSubmit={handleSubmit(() => ask(true))}>
          <input hidden value="Subly" readOnly autoComplete="username" />
          <h2 className="full">{t('Account security')}</h2>
          {(['current', 'password'] as const).map((name) => (
            <Controller
              key={name}
              name={name}
              control={control}
              render={({ field, fieldState }) => (
                <Field
                  title={name === 'current' ? t('Current password') : t('New password')}
                  wide
                  error={fieldState.error?.message && t(fieldState.error.message)}
                >
                  <Input
                    {...field}
                    type="password"
                    autoComplete={name === 'current' ? 'current-password' : 'new-password'}
                    required
                    aria-invalid={fieldState.invalid}
                    maxLength={128}
                    placeholder={t('At least 10 characters')}
                  />
                </Field>
              )}
            />
          ))}
          <Button className="full" htmlType="submit" disabled={busy}>
            {t('Change password and sign out')}
          </Button>
        </form>
      </Card>
      <ConfirmDialog
        title={t('Account security')}
        message={t('Updating your password will sign you out. Continue?')}
        confirmLabel={t('Confirm change')}
        busy={busy}
        open={confirm}
        onCancel={() => ask(false)}
        onConfirm={() => void submit()}
      />
    </>
  )
}
