import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ChangePasswordDialog from '../../../src/components/me/ChangePasswordDialog'
import type { useToast } from '../../../src/context/ToastContext'
import { ValidationError } from '../../../src/errors/ValidationError'
import type { useChangePassword } from '../../../src/hooks/useProfile'

const mutateAsync = vi.fn()
const success = vi.fn()
const error = vi.fn()

// ChangePasswordDialog only reads `mutateAsync` from useChangePassword —
// isPending/isError/... on the real useMutation result are never touched.
vi.mock(
  '../../../src/hooks/useProfile',
  (): { useChangePassword: () => Pick<ReturnType<typeof useChangePassword>, 'mutateAsync'> } => ({
    useChangePassword: () => ({ mutateAsync }),
  }),
)

vi.mock(
  '../../../src/context/ToastContext',
  (): { useToast: () => Pick<ReturnType<typeof useToast>, 'success' | 'error'> } => ({
    useToast: () => ({ success, error }),
  }),
)

function fillForm({ current = 'oldpassword1', next = 'newpassword1' } = {}) {
  fireEvent.change(screen.getByLabelText(/current password/i), { target: { value: current } })
  fireEvent.change(screen.getByLabelText(/^new password/i), { target: { value: next } })
  fireEvent.change(screen.getByLabelText(/confirm new password/i), { target: { value: next } })
}

const SERVER_MESSAGE = 'Password updated — your other devices have been signed out.'

describe('ChangePasswordDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mutateAsync.mockResolvedValue({ message: SERVER_MESSAGE })
  })

  it('submits the three fields', async () => {
    render(<ChangePasswordDialog open onClose={() => {}} />)
    fillForm()
    fireEvent.click(screen.getByRole('button', { name: /update password/i }))

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        currentPassword: 'oldpassword1',
        password: 'newpassword1',
        passwordConfirmation: 'newpassword1',
      }),
    )
  })

  it("confirms with the server's message and closes on success", async () => {
    const onClose = vi.fn()
    render(<ChangePasswordDialog open onClose={onClose} />)
    fillForm()
    fireEvent.click(screen.getByRole('button', { name: /update password/i }))

    await waitFor(() => expect(success).toHaveBeenCalledWith(SERVER_MESSAGE))
    expect(onClose).toHaveBeenCalled()
  })

  // Regression: a rejected change was once announced as a success and
  // closed the dialog.
  describe('when the current password is wrong', () => {
    beforeEach(() => {
      mutateAsync.mockRejectedValue(new ValidationError({ currentPassword: 'is incorrect' }))
    })

    it('shows the error on the current-password field', async () => {
      render(<ChangePasswordDialog open onClose={() => {}} />)
      fillForm()
      fireEvent.click(screen.getByRole('button', { name: /update password/i }))

      expect(await screen.findByText('is incorrect')).toBeInTheDocument()
      expect(screen.getByLabelText(/current password/i)).toHaveAttribute('aria-invalid', 'true')
    })

    it('does not claim success, and stays open', async () => {
      const onClose = vi.fn()
      render(<ChangePasswordDialog open onClose={onClose} />)
      fillForm()
      fireEvent.click(screen.getByRole('button', { name: /update password/i }))

      await screen.findByText('is incorrect')
      expect(success).not.toHaveBeenCalled()
      expect(onClose).not.toHaveBeenCalled()
    })

    it('recovers — a later valid submit still succeeds', async () => {
      render(<ChangePasswordDialog open onClose={() => {}} />)
      fillForm()
      fireEvent.click(screen.getByRole('button', { name: /update password/i }))
      await screen.findByText('is incorrect')

      mutateAsync.mockResolvedValue({ message: SERVER_MESSAGE })
      fireEvent.click(screen.getByRole('button', { name: /update password/i }))

      await waitFor(() => expect(success).toHaveBeenCalledWith(SERVER_MESSAGE))
    })
  })
})
