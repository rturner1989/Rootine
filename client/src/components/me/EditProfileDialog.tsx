import type { ChangeEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { useToast } from '../../context/ToastContext'
import { ValidationError } from '../../errors/ValidationError'
import { useFormSubmit } from '../../hooks/useFormSubmit'
import { useRemoveAvatar, useUpdateAvatar, useUpdateProfile } from '../../hooks/useProfile'
import type { User } from '../../types/user'
import { attempt } from '../../utils/attempt'
import FieldReveal from '../form/FieldReveal'
import TextInput from '../form/TextInput'
import Action from '../ui/Action'
import Card from '../ui/Card'
import Dialog from '../ui/Dialog'
import Medallion from '../ui/Medallion'

const TITLE = 'Edit profile'

type AvatarFailure = { reason: string | null; retryable: boolean }

function avatarFailureMessage({ reason }: AvatarFailure, uploading: boolean): string {
  const photoPart = uploading ? "the new photo didn't upload" : "the photo wasn't removed"
  return `Your name and email are saved, but ${photoPart}${reason ? ` (${reason})` : ''}.`
}

export type EditProfileDialogProps = {
  open: boolean
  onClose: () => void
  profile?: User
}

export default function EditProfileDialog({ open, onClose, profile }: EditProfileDialogProps) {
  const toast = useToast()
  const updateProfile = useUpdateProfile()
  const updateAvatar = useUpdateAvatar()
  const removeAvatar = useRemoveAvatar()
  const fileRef = useRef<HTMLInputElement>(null)
  const photoButtonRef = useRef<HTMLButtonElement>(null)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [lastSavedEmail, setLastSavedEmail] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  // The picked file is held until save so the dialog can be cancelled —
  // uploading on pick would strand a new avatar behind a Cancel.
  const [pickedFile, setPickedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [clearAvatar, setClearAvatar] = useState(false)
  // Set when the name and email saved but the photo didn't. The dialog stays
  // open on the saved values, so the user can retry the photo on its own.
  const [avatarFailure, setAvatarFailure] = useState<AvatarFailure | null>(null)
  const [retryingAvatar, setRetryingAvatar] = useState(false)
  const [wasOpen, setWasOpen] = useState(false)

  // Object URLs leak until revoked, and a new one is minted per pick.
  useEffect(() => {
    if (!pickedFile) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(pickedFile)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [pickedFile])

  const shownAvatar = previewUrl ?? (clearAvatar ? null : profile?.avatar_url)
  const savedEmail = profile?.email ?? ''
  const typedEmail = email.trim().toLowerCase()
  const emailChanged = typedEmail !== savedEmail
  const initial = name[0]?.toUpperCase() ?? '?'

  function handlePick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setPickedFile(file)
    setClearAvatar(false)
    setAvatarFailure(null)
  }

  function handleRemove() {
    setPickedFile(null)
    setClearAvatar(true)
    setAvatarFailure(null)
  }

  function finish() {
    toast.success('Profile updated')
    onClose()
  }

  // The password field goes once a new email is saved, and would take the focus
  // with it if Enter was pressed there.
  function keepFocusInDialog() {
    const focused = document.activeElement
    if (!focused) return

    if (focused.matches('body, [type="password"]')) photoButtonRef.current?.focus()
  }

  async function saveAvatar(): Promise<boolean> {
    const failure = await attempt(async () => {
      if (pickedFile) await updateAvatar.mutateAsync(pickedFile)
      else if (clearAvatar) await removeAvatar.mutateAsync()
    })
    if (!failure) {
      setAvatarFailure(null)
      return true
    }

    // A rejected file fails the same way twice, so only a dropped request
    // gets a retry; a rejection asks for a different photo instead.
    if (failure.error instanceof ValidationError) {
      setAvatarFailure({ reason: failure.error.fields.avatar ?? failure.error.message, retryable: false })
    } else {
      setAvatarFailure({ reason: null, retryable: true })
    }
    return false
  }

  async function retryAvatar() {
    setRetryingAvatar(true)
    const saved = await saveAvatar()
    setRetryingAvatar(false)
    if (saved) finish()
  }

  const { submitting, handleSubmit, fieldErrors, clearFieldErrors, formRef } = useFormSubmit({
    action: async () => {
      // An unchanged email stays out: sending this dialog's copy would undo a
      // change made on another device.
      await updateProfile.mutateAsync(emailChanged ? { name, email, currentPassword } : { name })
      setCurrentPassword('')
      if (emailChanged) keepFocusInDialog()
      // Avatar work runs after the profile save so a rejected email
      // doesn't leave a new picture attached to unsaved details.
      if (await saveAvatar()) finish()
    },
    errorMessage: "Couldn't save your profile",
  })

  // Seeds the form once per open, never on a new `profile`: a refetch would
  // overwrite what the user had typed. Done in render rather than an effect,
  // which would draw one frame with the last visit's email and flash the
  // password field.
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setName(profile?.name ?? '')
      setEmail(savedEmail)
      setLastSavedEmail(savedEmail)
      setCurrentPassword('')
      setPickedFile(null)
      setClearAvatar(false)
      setAvatarFailure(null)
      clearFieldErrors()
    }
  } else if (savedEmail !== lastSavedEmail) {
    // The email changed on another device: an untouched field follows it, so
    // it never shows an address the account has left.
    setLastSavedEmail(savedEmail)
    if (typedEmail === lastSavedEmail) setEmail(savedEmail)
  }

  return (
    <Dialog open={open} onClose={onClose} title={TITLE}>
      <Card.Header divider={false}>
        <p className="text-lg font-extrabold text-ink">{TITLE}</p>
      </Card.Header>

      <form ref={formRef} onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 gap-4">
        <Card.Body scroll={false} className="flex flex-col gap-4">
          <div className="flex items-center gap-4">
            <Medallion className="!w-20 !h-20 !text-3xl shrink-0">
              {shownAvatar ? <img src={shownAvatar} alt="" className="w-full h-full object-cover" /> : initial}
            </Medallion>

            <div className="flex flex-col items-start gap-1.5">
              {/* sr-only keeps the input focusable, which would put an
                  invisible tab stop next to the button that triggers it.
                  The button is the control; this is just the mechanism. */}
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic"
                onChange={handlePick}
                className="sr-only"
                tabIndex={-1}
                aria-label="Choose a profile picture"
              />
              <Action ref={photoButtonRef} type="button" variant="secondary" onClick={() => fileRef.current?.click()}>
                {shownAvatar ? 'Change photo' : 'Add a photo'}
              </Action>
              {shownAvatar && (
                <Action type="button" variant="ghost" onClick={handleRemove} className="text-xs hover:text-coral-deep">
                  Remove photo
                </Action>
              )}
            </div>
          </div>

          {avatarFailure && (
            <div role="alert" className="flex items-center gap-3 rounded-md bg-coral/10 px-3 py-2.5">
              <p className="flex-1 text-xs font-semibold text-coral-deep">
                {avatarFailureMessage(avatarFailure, Boolean(pickedFile))}
              </p>
              {avatarFailure.retryable && (
                <Action type="button" variant="ghost-danger" onClick={retryAvatar} disabled={retryingAvatar}>
                  {retryingAvatar ? 'Retrying…' : 'Retry'}
                </Action>
              )}
            </div>
          )}

          <TextInput
            label="Name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={fieldErrors.name}
            autoComplete="name"
            required
          />

          <TextInput
            label="Email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            error={fieldErrors.email}
            autoComplete="email"
            required
          />

          <FieldReveal show={emailChanged}>
            <TextInput
              label="Current password"
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              hint="Needed to change your email."
              error={fieldErrors.currentPassword}
              autoComplete="current-password"
              required
            />
          </FieldReveal>
        </Card.Body>

        <Card.Footer divider={false} className="flex justify-end gap-2.5">
          <Action type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Action>
          <Action type="submit" variant="primary" disabled={submitting || (emailChanged && !currentPassword)}>
            {submitting ? 'Saving…' : 'Save'}
          </Action>
        </Card.Footer>
      </form>
    </Dialog>
  )
}
