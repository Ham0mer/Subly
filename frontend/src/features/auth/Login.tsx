import { KeyIcon } from 'naive-icons'
import { fieldError } from '../../lib/field-error'
import { useTranslation } from 'react-i18next'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button, Input, Card } from 'animal-island-ui'
import { LanguageSelect } from '../../components/LanguageSelect'
import { Art, Logo, request, reload, useTask } from '../../components/Ledger'
import { loginSchema } from './lib/schema'
export function Login({ setup }: { setup: boolean }) {
  const { t } = useTranslation()
  const { busy, run } = useTask()
  const schema = loginSchema(setup)
  const {
    control,
    setError,
    handleSubmit,
    formState: { errors },
  } = useForm({
    defaultValues: { password: '', confirm: '' },
    resolver: zodResolver(schema),
  })
  return (
    <main className="login">
      <Card type="dashed" className="panel">
        <form
          onSubmit={handleSubmit(({ password }) =>
            run(
              async () => {
                await request('login', 'POST', { password, setup })
                await reload()
              },
              fieldError(setError, ['password']),
            ),
          )}
        >
          <Logo />
          <LanguageSelect />
          <Art name="island" />
          <h1>{setup ? t('Create your private ledger') : t('Welcome back')}</h1>
          <p>
            {setup
              ? t('Set a password with at least 10 characters to get started.')
              : t('Sign in to manage your subscriptions and assets.')}
          </p>
          <input hidden value="Subly" readOnly autoComplete="username" />
          <Controller
            name="password"
            control={control}
            render={({ field }) => (
              <Input
                {...field}
                type="password"
                aria-label={t('Password')}
                aria-invalid={!!errors.password}
                aria-describedby={errors.password ? 'login-error' : undefined}
                required
                minLength={10}
                maxLength={128}
                prefix={<KeyIcon size={18} />}
                autoComplete={setup ? 'new-password' : 'current-password'}
                placeholder={setup ? t('Set a password') : t('Enter your password')}
              />
            )}
          />
          {errors.password && (
            <p id="login-error" className="warning" role="alert">
              {t(errors.password.message || 'Invalid password')}
            </p>
          )}
          {setup && (
            <Controller
              name="confirm"
              control={control}
              render={({ field }) => (
                <Input
                  {...field}
                  type="password"
                  aria-label={t('Confirm password')}
                  aria-invalid={!!errors.confirm}
                  aria-describedby={errors.confirm ? 'confirm-error' : undefined}
                  required
                  minLength={10}
                  maxLength={128}
                  prefix={<KeyIcon size={18} />}
                  autoComplete="new-password"
                  placeholder={t('Repeat your password')}
                />
              )}
            />
          )}
          {errors.confirm && (
            <p id="confirm-error" className="warning" role="alert">
              {t(errors.confirm.message || 'Please check the form')}
            </p>
          )}
          <Button type="primary" size="large" htmlType="submit" block loading={busy} disabled={busy}>
            {setup ? t('Create ledger') : t('Sign in')}
          </Button>
        </form>
      </Card>
    </main>
  )
}
