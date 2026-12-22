import { FormProvider, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { fieldError } from '../../lib/field-error'
import { serviceSchema, serviceFields, type ServiceFields } from './lib/service-schema'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { useTranslation } from 'react-i18next'
import { useState, type ComponentType, type ReactNode } from 'react'
import { Button, Collapse } from 'animal-island-ui'
import type { ServicePatch } from '../../lib/ledger/services.ts'
import { flash, useTask } from '../../components/Ledger'
export function Group({
  icon: Icon,
  title,
  status,
  children,
  submit,
  busy,
  save,
}: {
  icon: ComponentType<{ size: number }>
  title: string
  status: string
  children: ReactNode
  busy: boolean
  submit: (data: FormData) => ServicePatch
  save: (patch: ServicePatch) => Promise<void>
}) {
  const { t } = useTranslation()

  const [version, advance] = useState(0)
  const [question, ask] = useState('')
  const form = useForm<ServiceFields>({ resolver: zodResolver(serviceSchema) })
  function persist(patch: ServicePatch) {
    ask('')
    return run(
      async () => {
        await save(patch)
        form.reset({})
        advance((v) => v + 1)
        flash(t('{{section}} saved', { section: title }))
      },
      fieldError(form.setError, serviceFields),
    )
  }
  const { run, busy: saving } = useTask()
  return (
    <Collapse
      question={
        <span className="service-heading">
          <span className="service-icon">
            <Icon size={18} />
          </span>
          <strong>{title}</strong>
          <small>{status}</small>
        </span>
      }
      answer={
        <>
          <FormProvider {...form}>
            <form
              key={version}
              onSubmit={(event) => {
                event.preventDefault()
                form.reset(submit(new FormData(event.currentTarget)), { keepDefaultValues: true })
                void form.handleSubmit((values) => {
                  if (values.origins) return ask('Access changes may sign out other devices. Continue?')
                  if (Object.values(values).includes(null))
                    return ask('Remove the selected credentials?')
                  return persist(values)
                })()
              }}
            >
              <fieldset disabled={saving || busy}>
                {children}
                <Button
                  type="primary"
                  htmlType="submit"
                  block
                  disabled={busy || saving}
                  loading={saving}
                >
                  {t('Save {{section}}', { section: title })}
                </Button>
              </fieldset>
            </form>
          </FormProvider>
          <ConfirmDialog
            open={!!question}
            busy={saving || busy}
            title={title}
            message={question ? t(question) : ''}
            confirmLabel={t('Confirm changes')}
            onCancel={() => {
              ask('')
              form.reset({})
            }}
            onConfirm={() => void form.handleSubmit(persist)()}
          />
        </>
      }
    />
  )
}
