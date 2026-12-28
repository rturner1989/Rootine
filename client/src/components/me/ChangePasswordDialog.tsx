import { useEffect, useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { useFormSubmit } from '../../hooks/useFormSubmit'
import { useChangePassword } from '../../hooks/useProfile'
import PasswordStrengthBar from '../form/PasswordStrengthBar'
import TextInput from '../form/TextInput'
import Action from '../ui/Action'
import Card from '../ui/Card'
import Dialog from '../ui/Dialog'

const TITLE = 'Change password'

export type ChangePasswordDialogProps = {
  open: boolean
  onClose: () => void
}

export default function ChangePasswordDialog({ open, onClose }: ChangePasswordDialogProps) {
  const toast = useToast()
  const changePassword = useChangePassword()

  const [currentPassword, setCurrentPassword] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirmation, setPasswordConfirmation] = useState('')

  const { submitting, handleSubmit, fieldErrors, clearFieldErrors, formRef } = useFormSubmit({
    action: async () => {
      const { message } = await changePassword.mutateAsync({ currentPassword, password, passwordConfirmation })
      toast.success(message)
      onClose()
    },
    errorMessage: "Couldn't update your password",
  })

  useEffect(() => {
    if (!open) return
    setCurrentPassword('')
    setPassword('')
    setPasswordConfirmation('')
    clearFieldErrors()
  }, [open, clearFieldErrors])

  return (
    <Dialog open={open} onClose={onClose} title={TITLE}>
      <Card.Header divider={false}>
        <p className="text-lg font-extrabold text-ink">{TITLE}</p>
      </Card.Header>

      <form ref={formRef} onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 gap-4">
        <Card.Body scroll={false} className="flex flex-col gap-4">
          <TextInput
            label="Current password"
            type="password"
            value={currentPassword}
            onChange={(event) => setCurrentPassword(event.target.value)}
            error={fieldErrors.currentPassword}
            autoComplete="current-password"
            required
          />

          <div>
            <TextInput
              label="New password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={fieldErrors.password}
              autoComplete="new-password"
              required
            />
            {!fieldErrors.password && <PasswordStrengthBar password={password} />}
          </div>

          <TextInput
            label="Confirm new password"
            type="password"
            value={passwordConfirmation}
            onChange={(event) => setPasswordConfirmation(event.target.value)}
            error={fieldErrors.passwordConfirmation}
            autoComplete="new-password"
            required
          />
        </Card.Body>

        <Card.Footer divider={false} className="flex justify-end gap-2.5">
          <Action type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Action>
          <Action type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Saving…' : 'Update password'}
          </Action>
        </Card.Footer>
      </form>
    </Dialog>
  )
}
