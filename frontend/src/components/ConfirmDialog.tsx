import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button, Modal } from 'animal-island-ui'

type Props = {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  busy: boolean
  onCancel: () => void
  onConfirm: () => void
}
export function ConfirmDialog(props: Props) {
  const { t } = useTranslation()
  const actions = useRef<HTMLDivElement>(null)
  const { open, busy, onCancel } = props
  // Drawer and Modal both listen on document. Only the top confirmation owns these keys.
  useEffect(() => {
    if (!open) return
    function handleKey(event: KeyboardEvent) {
      if (event.key !== 'Escape' && event.key !== 'Tab') return
      event.preventDefault()
      event.stopPropagation()
      if (busy) return
      if (event.key === 'Escape') {
        onCancel()
        return
      }
      const buttons = Array.from(
        actions.current?.querySelectorAll<HTMLButtonElement>('button:enabled') ?? [],
      )
      if (!buttons.length) return
      const current = buttons.findIndex((button) => button === document.activeElement)
      const step = event.shiftKey ? -1 : 1
      let next = (current + step + buttons.length) % buttons.length
      if (current === -1) next = event.shiftKey ? buttons.length - 1 : 0
      buttons[next].focus()
    }
    document.addEventListener('keydown', handleKey, true)
    return () => document.removeEventListener('keydown', handleKey, true)
  }, [open, busy, onCancel])
  return (
    <Modal
      open={props.open}
      title={props.title}
      typewriter={false}
      onClose={props.busy ? undefined : props.onCancel}
      maskClosable={!props.busy}
      footer={
        <div ref={actions} className="flex flex-wrap justify-end gap-3">
          <Button disabled={props.busy} onClick={props.onCancel}>
            {t('Cancel')}
          </Button>
          <Button
            type="primary"
            danger
            disabled={props.busy}
            loading={props.busy}
            onClick={props.onConfirm}
          >
            {props.confirmLabel}
          </Button>
        </div>
      }
    >
      <p>{props.message}</p>
    </Modal>
  )
}
