import { useState } from 'react'
import { useToast } from '../context/ToastContext'
import { useUpdateProfile } from './useProfile'

const GEOLOCATION_OPTIONS = { timeout: 10_000, maximumAge: 60_000 }

// The one location the forecast is fetched for. Saving sends a null label
// so the server names it; clearing drops the coordinates and the server
// falls back to its default.
export function useWeatherLocation() {
  const updateProfile = useUpdateProfile()
  const toast = useToast()
  const [locating, setLocating] = useState(false)

  function saveCurrentLocation(): void {
    if (!('geolocation' in navigator)) {
      toast.error("Your browser doesn't support location")
      return
    }

    // Browsers refuse geolocation on insecure origins (anything but HTTPS
    // or localhost) — getCurrentPosition would fire PERMISSION_DENIED with
    // no prompt, which reads as a user denial. Name the real reason.
    if (!window.isSecureContext) {
      toast.warn('Location needs a secure (HTTPS) connection')
      return
    }

    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false)
        updateProfile.mutate(
          { latitude: position.coords.latitude, longitude: position.coords.longitude, location_label: null },
          {
            onSuccess: () => toast.success('Location updated'),
            onError: () => toast.error("Couldn't save location — try again"),
          },
        )
      },
      (error) => {
        setLocating(false)
        if (error.code === error.PERMISSION_DENIED) {
          toast.warn('Location denied — keeping your current one')
        } else {
          toast.error("Couldn't get your location")
        }
      },
      GEOLOCATION_OPTIONS,
    )
  }

  function clearLocation(): void {
    updateProfile.mutate(
      { latitude: null, longitude: null, location_label: null },
      {
        onSuccess: () => toast.success('Location cleared'),
        onError: () => toast.error("Couldn't clear location — try again"),
      },
    )
  }

  return {
    saveCurrentLocation,
    clearLocation,
    locating: locating || (updateProfile.isPending && updateProfile.variables?.latitude != null),
    busy: locating || updateProfile.isPending,
  }
}
