// @vitest-environment jsdom
import { afterEach, expect, test } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { Button, Drawer } from 'animal-island-ui'
import i18n from '../../i18n'
import { ConfirmDialog } from '../ConfirmDialog'

afterEach(cleanup)
function Detail() {
  const [open, setOpen] = useState(true)
  const [confirm, setConfirm] = useState(false)
  return (
    <Drawer open={open} title="Details" pushBackground onClose={() => setOpen(false)}>
      <Button onClick={() => setConfirm(true)}>Remove</Button>
      <ConfirmDialog
        open={confirm}
        title="Delete?"
        message="Cannot undo"
        busy={false}
        confirmLabel="Yes"
        onCancel={() => setConfirm(false)}
        onConfirm={() => setOpen(false)}
      />
    </Drawer>
  )
}
test('抽屉内的确认框独占 Tab 和 Escape，取消后焦点回到删除按钮', async () => {
  render(<Detail />)
  const remove = screen.getByRole('button', { name: 'Remove' })
  await waitFor(() =>
    expect(screen.getByRole('dialog', { name: 'Details' }).contains(document.activeElement)).toBe(true),
  )
  remove.focus()
  fireEvent.click(remove)
  const cancel = screen.getByRole('button', { name: i18n.t('Cancel') })
  await waitFor(() => expect(document.activeElement).toBe(cancel))
  fireEvent.keyDown(cancel, { key: 'Tab' })
  const confirm = screen.getByRole('button', { name: 'Yes' })
  expect(document.activeElement).toBe(confirm)
  fireEvent.keyDown(confirm, { key: 'Tab' })
  expect(document.activeElement).toBe(cancel)
  fireEvent.keyDown(cancel, { key: 'Tab', shiftKey: true })
  expect(document.activeElement).toBe(confirm)
  fireEvent.keyDown(confirm, { key: 'Escape' })
  expect(screen.queryByRole('dialog', { name: 'Delete?' })).toBeNull()
  expect(screen.getByRole('dialog', { name: 'Details' })).toBeTruthy()
  expect(document.activeElement).toBe(remove)
  fireEvent.keyDown(remove, { key: 'Escape' })
  expect(screen.queryByRole('dialog', { name: 'Details' })).toBeNull()
})
