import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import EditProfileDialog from '../../../src/components/me/EditProfileDialog'
import type { useToast } from '../../../src/context/ToastContext'
import { ServerError } from '../../../src/errors/ServerError'
import { ValidationError } from '../../../src/errors/ValidationError'
import type { useRemoveAvatar, useUpdateAvatar, useUpdateProfile } from '../../../src/hooks/useProfile'
import type { User } from '../../../src/types/user'

const updateProfile = vi.fn()
const updateAvatar = vi.fn()
const removeAvatar = vi.fn()
const success = vi.fn()

// EditProfileDialog only reads `mutateAsync` off each of these three
// mutations — isPending/isError/... on the real useMutation results are
// never touched.
vi.mock(
  '../../../src/hooks/useProfile',
  (): {
    useUpdateProfile: () => Pick<ReturnType<typeof useUpdateProfile>, 'mutateAsync'>
    useUpdateAvatar: () => Pick<ReturnType<typeof useUpdateAvatar>, 'mutateAsync'>
    useRemoveAvatar: () => Pick<ReturnType<typeof useRemoveAvatar>, 'mutateAsync'>
  } => ({
    useUpdateProfile: () => ({ mutateAsync: updateProfile }),
    useUpdateAvatar: () => ({ mutateAsync: updateAvatar }),
    useRemoveAvatar: () => ({ mutateAsync: removeAvatar }),
  }),
)

vi.mock(
  '../../../src/context/ToastContext',
  (): { useToast: () => Pick<ReturnType<typeof useToast>, 'success' | 'error'> } => ({
    useToast: () => ({ success, error: vi.fn() }),
  }),
)

function userFixture(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    email: 'rob@rootine.app',
    name: 'Rob',
    timezone: 'UTC',
    onboarded: true,
    onboarding_intent: null,
    onboarding_step_reached: 7,
    avatar_url: null,
    latitude: null,
    longitude: null,
    location_label: 'Greenwich (default)',
    location_is_default: true,
    notify_care_reminders: true,
    notify_achievements: true,
    joined_on: '2026-01-01',
    home_view: 'house',
    pinned_entry_kinds: [],
    ...overrides,
  }
}

const PROFILE = userFixture({ avatar_url: '/rails/active_storage/blob.jpg' })

function pickFile(file: File) {
  const input = screen.getByLabelText(/choose a profile picture/i)
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  fireEvent.change(input)
}

const FILE = new File(['bytes'], 'avatar.jpg', { type: 'image/jpeg' })

describe('EditProfileDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    updateProfile.mockResolvedValue({})
    updateAvatar.mockResolvedValue({})
    removeAvatar.mockResolvedValue({})
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:preview')
    globalThis.URL.revokeObjectURL = vi.fn()
  })

  it('prefills from the profile', () => {
    render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)

    expect(screen.getByLabelText(/name/i)).toHaveValue('Rob')
    expect(screen.getByLabelText(/email/i)).toHaveValue('rob@rootine.app')
  })

  it('saves a name alone, leaving the email and avatar out', async () => {
    render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Robert' } })
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ name: 'Robert' }))
    expect(updateAvatar).not.toHaveBeenCalled()
    expect(removeAvatar).not.toHaveBeenCalled()
  })

  it('uploads a picked file on save', async () => {
    render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
    pickFile(FILE)
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => expect(updateAvatar).toHaveBeenCalledWith(FILE))
  })

  // Picking must not upload — otherwise Cancel would strand a new avatar
  // on the account.
  it('does not upload until save', () => {
    render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
    pickFile(FILE)

    expect(updateAvatar).not.toHaveBeenCalled()
  })

  it('removes the avatar on save when asked', async () => {
    render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
    fireEvent.click(screen.getByRole('button', { name: /remove/i }))
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => expect(removeAvatar).toHaveBeenCalled())
    expect(updateAvatar).not.toHaveBeenCalled()
  })

  it('offers removal only when there is an avatar', () => {
    render(<EditProfileDialog open onClose={() => {}} profile={userFixture({ avatar_url: null })} />)

    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /add a photo/i })).toBeInTheDocument()
  })

  // A picked file wins over a pending removal, so the two can't both fire.
  it('uploads rather than removes when a file is picked after Remove', async () => {
    render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
    fireEvent.click(screen.getByRole('button', { name: /remove/i }))
    pickFile(FILE)
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => expect(updateAvatar).toHaveBeenCalledWith(FILE))
    expect(removeAvatar).not.toHaveBeenCalled()
  })

  it('confirms and closes on success', async () => {
    const onClose = vi.fn()
    render(<EditProfileDialog open onClose={onClose} profile={PROFILE} />)
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => expect(success).toHaveBeenCalledWith('Profile updated'))
    expect(onClose).toHaveBeenCalled()
  })

  // The profile is a query result, so a refetch (window focus, or another
  // mutation invalidating it) hands back a new object with the same
  // contents. Keying the reset effect on it would wipe whatever the user
  // had typed.
  it('keeps typed edits when the profile query refetches underneath it', () => {
    const { rerender } = render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
    fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Half-typed nam' } })

    rerender(<EditProfileDialog open onClose={() => {}} profile={{ ...PROFILE }} />)

    expect(screen.getByLabelText(/name/i)).toHaveValue('Half-typed nam')
  })

  it('revokes the preview object URL rather than leaking it', async () => {
    const { unmount } = render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
    pickFile(FILE)
    await waitFor(() => expect(globalThis.URL.createObjectURL).toHaveBeenCalledWith(FILE))

    unmount()
    expect(globalThis.URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview')
  })

  describe('changing the email', () => {
    const passwordField = () => screen.queryByLabelText(/current password/i)
    const saveButton = () => screen.getByRole('button', { name: /^save$/i })

    function typeEmail(value: string) {
      fireEvent.change(screen.getByLabelText(/email/i), { target: { value } })
    }

    function typePassword(value: string) {
      fireEvent.change(screen.getByLabelText(/current password/i), { target: { value } })
    }

    it('asks for the password only while the email differs from the saved one', async () => {
      render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
      expect(passwordField()).not.toBeInTheDocument()

      typeEmail('new@rootine.app')
      expect(passwordField()).toHaveAccessibleDescription('Needed to change your email.')

      typeEmail('ROB@rootine.app')
      await waitFor(() => expect(passwordField()).not.toBeInTheDocument())
      expect(saveButton()).toBeEnabled()
    })

    it('follows the email when it changes on another device and the field is untouched', async () => {
      const { rerender } = render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
      rerender(<EditProfileDialog open onClose={() => {}} profile={{ ...PROFILE, email: 'elsewhere@rootine.app' }} />)
      expect(screen.getByLabelText(/email/i)).toHaveValue('elsewhere@rootine.app')
      expect(passwordField()).not.toBeInTheDocument()

      fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Robert' } })
      fireEvent.click(saveButton())

      await waitFor(() => expect(updateProfile).toHaveBeenCalledWith({ name: 'Robert' }))
    })

    it('counts the old email as a change once another device has moved the account off it', () => {
      const { rerender } = render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
      rerender(<EditProfileDialog open onClose={() => {}} profile={{ ...PROFILE, email: 'elsewhere@rootine.app' }} />)

      typeEmail(PROFILE.email)

      expect(passwordField()).toBeInTheDocument()
    })

    it('keeps an email being typed when the saved one changes underneath it', () => {
      const { rerender } = render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
      typeEmail('new@rootine.app')
      rerender(<EditProfileDialog open onClose={() => {}} profile={{ ...PROFILE, email: 'elsewhere@rootine.app' }} />)

      expect(screen.getByLabelText(/email/i)).toHaveValue('new@rootine.app')
      expect(passwordField()).toBeInTheDocument()
    })

    it('keeps Save off until a password is typed, then sends it', async () => {
      render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
      typeEmail('new@rootine.app')
      expect(saveButton()).toBeDisabled()

      typePassword('greenthumb99')
      fireEvent.click(saveButton())

      await waitFor(() =>
        expect(updateProfile).toHaveBeenCalledWith({
          name: 'Rob',
          email: 'new@rootine.app',
          currentPassword: 'greenthumb99',
        }),
      )
    })

    it('shows a wrong password on the field, focused, with everything typed kept', async () => {
      updateProfile.mockRejectedValueOnce(new ValidationError({ currentPassword: 'is incorrect' }))
      const onClose = vi.fn()
      render(<EditProfileDialog open onClose={onClose} profile={PROFILE} />)
      fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Robert' } })
      typeEmail('new@rootine.app')
      typePassword('wrong')
      fireEvent.click(saveButton())

      await waitFor(() => expect(passwordField()).toHaveAccessibleDescription('is incorrect'))
      await waitFor(() => expect(passwordField()).toHaveFocus())
      expect(passwordField()).toHaveValue('wrong')
      expect(screen.getByLabelText(/name/i)).toHaveValue('Robert')
      expect(screen.getByLabelText(/email/i)).toHaveValue('new@rootine.app')
      expect(onClose).not.toHaveBeenCalled()
    })

    it('forgets the password and its error when closed and opened again', async () => {
      updateProfile.mockRejectedValueOnce(new ValidationError({ currentPassword: 'is incorrect' }))
      const { rerender } = render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
      typeEmail('new@rootine.app')
      typePassword('wrong')
      fireEvent.click(saveButton())
      await waitFor(() => expect(passwordField()).toHaveAttribute('aria-invalid', 'true'))

      rerender(<EditProfileDialog open={false} onClose={() => {}} profile={PROFILE} />)
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      rerender(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)

      // Synchronous: a field left over from the last visit would still be
      // fading out here.
      expect(passwordField()).not.toBeInTheDocument()
      typeEmail('other@rootine.app')
      expect(passwordField()).toHaveValue('')
      expect(passwordField()).not.toHaveAttribute('aria-invalid')
    })

    it('drops the field once the email saves, so a photo retry needs no password', async () => {
      updateAvatar.mockRejectedValueOnce(new ServerError())
      const onClose = vi.fn()
      const { rerender } = render(<EditProfileDialog open onClose={onClose} profile={PROFILE} />)
      typeEmail('new@rootine.app')
      typePassword('greenthumb99')
      pickFile(FILE)
      passwordField()?.focus()
      fireEvent.click(saveButton())
      await screen.findByRole('alert')

      rerender(<EditProfileDialog open onClose={onClose} profile={{ ...PROFILE, email: 'new@rootine.app' }} />)
      await waitFor(() => expect(passwordField()).not.toBeInTheDocument())
      expect(screen.getByRole('button', { name: /change photo/i })).toHaveFocus()

      fireEvent.click(screen.getByRole('button', { name: /^retry$/i }))
      await waitFor(() => expect(onClose).toHaveBeenCalled())

      typeEmail('another@rootine.app')
      expect(passwordField()).toHaveValue('')
    })
  })

  it('leaves the focus where the user is typing when only the photo fails', async () => {
    updateAvatar.mockRejectedValueOnce(new ServerError())
    render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
    pickFile(FILE)
    screen.getByLabelText(/name/i).focus()
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }))
    await screen.findByRole('alert')

    expect(screen.getByLabelText(/name/i)).toHaveFocus()
  })

  it('asks again when the email goes back to the first one after a save', async () => {
    updateAvatar.mockRejectedValueOnce(new ServerError())
    const { rerender } = render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'typo@rootine.app' } })
    fireEvent.change(screen.getByLabelText(/current password/i), { target: { value: 'greenthumb99' } })
    pickFile(FILE)
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }))
    await screen.findByRole('alert')
    rerender(<EditProfileDialog open onClose={() => {}} profile={{ ...PROFILE, email: 'typo@rootine.app' }} />)
    await waitFor(() => expect(screen.queryByLabelText(/current password/i)).not.toBeInTheDocument())

    fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'rob@rootine.app' } })

    expect(screen.getByLabelText(/current password/i)).toHaveValue('')
  })

  describe('when the details save but the photo does not', () => {
    it('keeps the dialog open, says what saved, and retries just the photo', async () => {
      updateAvatar.mockRejectedValueOnce(new ServerError())
      const onClose = vi.fn()
      render(<EditProfileDialog open onClose={onClose} profile={PROFILE} />)
      fireEvent.change(screen.getByLabelText(/name/i), { target: { value: 'Robert' } })
      pickFile(FILE)
      fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        "Your name and email are saved, but the new photo didn't upload.",
      )
      expect(screen.queryByText(/couldn't save your profile/i)).not.toBeInTheDocument()
      expect(screen.getByLabelText(/name/i)).toHaveValue('Robert')
      expect(onClose).not.toHaveBeenCalled()
      expect(success).not.toHaveBeenCalled()

      updateProfile.mockClear()
      fireEvent.click(screen.getByRole('button', { name: /^retry$/i }))

      await waitFor(() => expect(onClose).toHaveBeenCalled())
      expect(updateAvatar).toHaveBeenCalledTimes(2)
      expect(updateProfile).not.toHaveBeenCalled()
      expect(success).toHaveBeenCalledWith('Profile updated')
    })

    it('gives the reason and no retry when the file itself is rejected', async () => {
      updateAvatar.mockRejectedValueOnce(new ValidationError({ avatar: 'must be an image' }))
      render(<EditProfileDialog open onClose={() => {}} profile={PROFILE} />)
      pickFile(FILE)
      fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

      expect(await screen.findByRole('alert')).toHaveTextContent(
        "Your name and email are saved, but the new photo didn't upload (must be an image).",
      )
      expect(screen.queryByRole('button', { name: /^retry$/i })).not.toBeInTheDocument()
    })
  })
})
