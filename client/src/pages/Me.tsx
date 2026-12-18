import { useState } from 'react'
import ChangePasswordDialog from '../components/me/ChangePasswordDialog'
import DangerZone from '../components/me/DangerZone'
import DeleteAccountDialog from '../components/me/DeleteAccountDialog'
import EditProfileDialog from '../components/me/EditProfileDialog'
import Hero from '../components/me/Hero'
import IntentCard from '../components/me/IntentCard'
import LocationCard from '../components/me/LocationCard'
import NotificationsCard from '../components/me/NotificationsCard'
import StatStrip from '../components/me/StatStrip'
import Action from '../components/ui/Action'
import ErrorState from '../components/ui/errors/ErrorState'
import Skeleton from '../components/ui/Skeleton'
import { useToast } from '../context/ToastContext'
import { useProfile, useUpdateProfile } from '../hooks/useProfile'

// Mirrors NotificationsCard's own (unexported) NotificationPreferenceField —
// the only two User fields the notifications toggle row writes to.
type PreferenceField = 'notify_care_reminders' | 'notify_achievements'

type MeDialog = 'profile' | 'password' | 'delete'

const STAT_PLACEHOLDERS = [1, 2, 3, 4]

function renderLoading() {
  return (
    <Skeleton.Region label="Loading your settings…" className="flex flex-col gap-4 px-3 lg:px-6 py-4 lg:py-6">
      <Skeleton.Card className="flex-col sm:flex-row items-center gap-5 sm:gap-6 p-5 sm:px-6">
        <Skeleton variant="round" className="shrink-0 w-[120px] h-[120px]" />
        <div className="flex-1 w-full flex flex-col items-center sm:items-start gap-2.5">
          <Skeleton variant="line" className="h-2.5 w-24" />
          <Skeleton variant="line" className="h-7 w-1/2" />
          <Skeleton variant="line" className="w-1/3" />
        </div>
      </Skeleton.Card>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {STAT_PLACEHOLDERS.map((placeholder) => (
          <Skeleton key={placeholder} className="h-[68px]" />
        ))}
      </div>
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <Skeleton.Card className="px-6 py-5 gap-3">
          <Skeleton variant="line" className="h-4 w-24" />
          <Skeleton.Text lines={2} />
        </Skeleton.Card>
        <div className="flex flex-col gap-4">
          <Skeleton.Card className="px-6 py-5 gap-3">
            <Skeleton variant="line" className="h-4 w-32" />
            <Skeleton.Text lines={3} />
          </Skeleton.Card>
          <Skeleton.Card className="px-6 py-5 gap-3">
            <Skeleton variant="line" className="h-4 w-24" />
            <Skeleton.Text lines={2} />
          </Skeleton.Card>
        </div>
      </div>
    </Skeleton.Region>
  )
}

export default function Me() {
  const { data: profile, isLoading, error, refetch } = useProfile()
  const updateProfile = useUpdateProfile()
  const toast = useToast()
  const [openDialog, setOpenDialog] = useState<MeDialog | null>(null)

  // Saving is silent and its effect lives in another surface (the bell),
  // so confirm the change here. On failure the cache refetch snaps the
  // switch back by itself, which otherwise reads as the tap not landing.
  function handlePreferenceChange(field: PreferenceField, value: boolean, label: string): void {
    updateProfile.mutate(
      { [field]: value },
      {
        onSuccess: () => toast.success(value ? `${label} on` : `${label} hidden`),
        onError: () => toast.error("Couldn't save that — try again"),
      },
    )
  }

  if (isLoading) return renderLoading()

  if (error) {
    return (
      <ErrorState
        scheme="500"
        title={
          <>
            Couldn't load your <em>settings</em>
          </>
        }
        description="We couldn't fetch your profile. Try again, or head back home."
        actions={[
          <Action key="retry" type="button" variant="primary" onClick={() => refetch()}>
            Try again
          </Action>,
        ]}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4 px-3 lg:px-6 py-4 lg:py-6">
      <Hero profile={profile} onEdit={() => setOpenDialog('profile')} />
      <StatStrip stats={profile?.stats} />

      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <IntentCard profile={profile} />
        <div className="flex flex-col gap-4">
          <NotificationsCard profile={profile} onChange={handlePreferenceChange} />
          <LocationCard profile={profile} />
        </div>
      </div>

      <DangerZone onChangePassword={() => setOpenDialog('password')} onDeleteAccount={() => setOpenDialog('delete')} />

      <EditProfileDialog open={openDialog === 'profile'} onClose={() => setOpenDialog(null)} profile={profile} />
      <ChangePasswordDialog open={openDialog === 'password'} onClose={() => setOpenDialog(null)} />
      <DeleteAccountDialog open={openDialog === 'delete'} onClose={() => setOpenDialog(null)} profile={profile} />
    </div>
  )
}
