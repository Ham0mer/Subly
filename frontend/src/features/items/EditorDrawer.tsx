import { lazy, Suspense, useLayoutEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Drawer } from 'animal-island-ui'
import { edit, useAppStore } from '../../components/Ledger'
import { LoadingRegion, RowPlaceholders, FieldPlaceholders } from '../../components/Skeletons'

// Keep the frame mounted for the library's slide transitions. Fetch only the active editor.
const Detail = lazy(() => import('./Detail').then(({ Detail }) => ({ default: Detail })))
const PaymentForm = lazy(() =>
  import('./PaymentForm').then(({ PaymentForm }) => ({ default: PaymentForm })),
)
const ItemForm = lazy(() => import('./ItemForm').then(({ ItemForm }) => ({ default: ItemForm })))

export default function EditorDrawer() {
  const { t } = useTranslation()

  const modal = useAppStore((s) => s.modal)
  const open = modal !== null

  useLayoutEffect(() => {
    if (!open) return
    const trigger = document.activeElement
    // Restore focus before Drawer does, so a partly visible trigger doesn't scroll the page.
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [open])

  function heading() {
    if (!modal) return undefined
    if (modal.type === 'pay') return t('Record payment')
    if (modal.type !== 'form') return t('Item details')
    if (modal.item) return t('Edit item')
    return modal.kind === 'subscription' ? t('Add subscription') : t('Add asset')
  }
  return (
    <Drawer
      open={open}
      onClose={() => edit(null)}
      width="min(520px, 100vw)"
      title={heading()}
      pushBackground
    >
      <Suspense
        fallback={
          <LoadingRegion>
            {modal?.type === 'detail' ? (
              <RowPlaceholders count={5} />
            ) : (
              <FieldPlaceholders pairs={modal?.type === 'pay' ? 1 : 3} />
            )}
          </LoadingRegion>
        }
      >
        {modal?.type === 'form' && <ItemForm {...modal} />}
        {modal?.type === 'detail' && <Detail {...modal} />}
        {modal?.type === 'pay' && <PaymentForm {...modal} />}
      </Suspense>
    </Drawer>
  )
}
