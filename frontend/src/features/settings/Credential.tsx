import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { Button, Input } from 'animal-island-ui'
import type { SecretName } from '../../lib/ledger/services.ts'
import { Field, flash } from '../../components/Ledger'
export function Credential({
  title,
  name,
  configured,
}: {
  title: string
  name: SecretName
  configured: boolean
}) {
  const { t } = useTranslation()

  const [draft, setDraft] = useState('')
  const [remove, setRemove] = useState(false)
  const [visible, setVisible] = useState(false)
  const placeholder = configured ? t('Configured. Leave blank to keep.') : t('Not set')
  const apiKey = name === 'readKey' || name === 'writeKey'
  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(draft)
      flash(t('Copied. Store it safely.'))
    } catch {
      setVisible(true)
      flash(t('Clipboard unavailable. Copy it manually.'), true)
    }
  }
  function generate() {
    const bytes = crypto.getRandomValues(new Uint8Array(32))
    setDraft(Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join(''))
    setVisible(false)
  }
  return (
    <div className="service-credential">
      <Field title={title} name={name}>
        <Input
          name={name}
          aria-label={title}
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          spellCheck={false}
          disabled={remove}
          minLength={apiKey ? 32 : 1}
          maxLength={apiKey ? 256 : 1024}
          value={remove ? '' : draft}
          placeholder={remove ? t('Removed on save') : placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onFocus={(e) => {
            if (apiKey && visible) e.target.select()
          }}
        />
      </Field>
      <div className="service-tools">
        {apiKey && !remove && (
          <Button size="small" type="text" onClick={generate}>
            {t('Generate')}{' '}
          </Button>
        )}
        {apiKey && draft && !remove && (
          <>
            <Button size="small" type="text" aria-pressed={visible} onClick={() => setVisible(!visible)}>
              {visible ? t('Hide') : t('Show')}
            </Button>
            <Button size="small" type="text" onClick={copyDraft}>
              {t('Copy')}{' '}
            </Button>
          </>
        )}
        {configured && (
          <>
            <Button size="small" type="text" aria-pressed={remove} onClick={() => setRemove(!remove)}>
              {remove ? t('Undo removal') : t('Remove')}
            </Button>
            {remove && <input type="hidden" name={name + 'Remove'} value="1" />}
          </>
        )}
      </div>
    </div>
  )
}
