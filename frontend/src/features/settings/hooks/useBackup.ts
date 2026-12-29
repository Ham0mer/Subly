import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { flash, request, signOut, useTask } from '../../../components/Ledger'
import { fieldError } from '../../../lib/field-error'
import { interfaceLanguage, type Language } from '../../../i18n/languages'
import { usePreferences } from '../../../stores/preferences'
import { backupFile, exportForm, importForm, fileLimit, type BackupPreview } from '../lib/backup-schema'

type BackupState =
  | { step: 'export' }
  | { step: 'import'; file?: File }
  | { step: 'preview' | 'confirm'; preview: BackupPreview }

function download(data: unknown) {
  const link = document.createElement('a')
  link.download = 'subly-' + new Date().toISOString().slice(0, 10) + '.backup.json'
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

export function useBackup() {
  const { t, i18n } = useTranslation()
  const { run, busy } = useTask()
  const [state, setState] = useState<BackupState>({ step: 'export' })
  const { control, handleSubmit, reset, setError } = useForm({
    resolver: zodResolver(state.step === 'export' ? exportForm : importForm),
    defaultValues: { password: '', passphrase: '', repeat: '' },
  })

  function start(step: 'export' | 'import') {
    reset()
    setState({ step })
  }

  function chooseFile(file: File) {
    if (file.size > fileLimit) {
      setState({ step: 'import' })
      flash(t('Choose a backup smaller than 32 MB.'), true)
    } else setState({ step: 'import', file })
    return false
  }

  const submit = handleSubmit(({ password, passphrase }) =>
    run(
      async () => {
        if (state.step === 'export') {
          const device = {
            ios: usePreferences.getState().ios,
            language: interfaceLanguage(i18n.resolvedLanguage || i18n.language),
          }
          const result = await request('admin/backup/export', 'POST', { password, passphrase, device })
          download(backupFile.parse(result))
          reset()
          flash(t('Encrypted backup downloaded'))
          return
        }
        if (state.step !== 'import' || !state.file) return
        const data = await state.file
          .text()
          .then(JSON.parse)
          .catch(() => null)
        const file = backupFile.safeParse(data)
        if (!file.success) throw new Error(t('Choose a valid encrypted Subly backup.'))
        const preview = await request<BackupPreview>('admin/backup/preview', 'POST', {
          password,
          passphrase,
          file: file.data,
        })
        reset()
        setState({ step: 'preview', preview })
      },
      fieldError(setError, ['password', 'passphrase']),
    ),
  )

  function confirm(open: boolean) {
    if ('preview' in state) setState({ step: open ? 'confirm' : 'preview', preview: state.preview })
  }

  function restore() {
    if (state.step !== 'confirm') return
    const { token } = state.preview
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
        start('import')
      }
    })
  }

  return { state, busy, control, start, chooseFile, submit, confirm, restore }
}
