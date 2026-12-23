import { render, screen, waitFor } from '@testing-library/react'
import { useRef } from 'react'
import { describe, expect, it } from 'vitest'
import ConfirmDialog, { type ConfirmDialogProps } from '../../../src/components/ui/ConfirmDialog'

function DialogWithField(props: Partial<ConfirmDialogProps>) {
  const fieldRef = useRef<HTMLInputElement>(null)

  return (
    <ConfirmDialog open onClose={() => {}} title="Delete Kitchen?" initialFocusRef={fieldRef} {...props}>
      <input ref={fieldRef} aria-label="Type the name" />
    </ConfirmDialog>
  )
}

describe('ConfirmDialog', () => {
  it('describes the dialog with its message so the consequence is announced', () => {
    render(
      <ConfirmDialog open onClose={() => {}} title="Delete Kitchen?" message="Kitchen will be removed." destructive />,
    )
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Kitchen will be removed.')
  })

  it('leaves the dialog undescribed when there is no message', () => {
    render(<ConfirmDialog open onClose={() => {}} title="Delete Kitchen?" />)
    expect(screen.getByRole('dialog')).not.toHaveAttribute('aria-describedby')
  })
  describe('where focus starts', () => {
    it('is Confirm when nothing is lost by it', async () => {
      render(<ConfirmDialog open onClose={() => {}} title="Mark all read?" />)
      await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm' })).toHaveFocus())
    })

    it('is Cancel when the action destroys something', async () => {
      render(<ConfirmDialog open onClose={() => {}} title="Delete Kitchen?" destructive />)
      await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus())
    })

    it('is the button the caller names, whatever the action', async () => {
      const { unmount } = render(
        <ConfirmDialog open onClose={() => {}} title="Delete?" destructive initialFocus="confirm" />,
      )
      await waitFor(() => expect(screen.getByRole('button', { name: 'Confirm' })).toHaveFocus())
      unmount()

      render(<ConfirmDialog open onClose={() => {}} title="Undo?" initialFocus="cancel" />)
      await waitFor(() => expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus())
    })

    it("is the caller's own field before either button", async () => {
      render(<DialogWithField destructive initialFocus="confirm" />)
      await waitFor(() => expect(screen.getByRole('textbox', { name: 'Type the name' })).toHaveFocus())
    })
  })
})
