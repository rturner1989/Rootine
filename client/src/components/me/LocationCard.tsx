import { faLocationCrosshairs, faLocationDot, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useRef } from 'react'
import { useWeatherLocation } from '../../hooks/useWeatherLocation'
import type { User } from '../../types/user'
import Action from '../ui/Action'
import Card from '../ui/Card'
import Heading from '../ui/Heading'
import SettingRow from './SettingRow'

export type LocationCardProps = {
  profile?: User
}

export default function LocationCard({ profile }: LocationCardProps) {
  const { saveCurrentLocation, clearLocation, locating, busy } = useWeatherLocation()
  const isDefault = profile?.location_is_default ?? true
  const useMyLocationRef = useRef<HTMLButtonElement>(null)
  const refocusAfterClear = useRef(false)

  // Clearing unmounts the Clear button, so hand focus to its neighbour
  // rather than dropping it to the page. Waits for the re-render: the
  // neighbour is disabled while the save is in flight.
  useEffect(() => {
    if (!refocusAfterClear.current || busy) return

    refocusAfterClear.current = false
    useMyLocationRef.current?.focus()
  }, [busy])

  function handleClear(): void {
    refocusAfterClear.current = true
    clearLocation()
  }

  return (
    <Card variant="paper-warm" className="px-6 py-5 gap-1">
      <div className="flex items-baseline gap-2.5 flex-wrap">
        <Heading as="h2" variant="panel">
          <em className="text-emerald">Location</em>
        </Heading>
        <span className="eyebrow-label ml-auto text-ink-soft">For weather</span>
      </div>

      <p className="text-xs text-ink-soft leading-relaxed mb-2">
        Today's forecast and your outdoor spaces use this. Nothing else reads it.
      </p>

      <SettingRow
        icon={<FontAwesomeIcon icon={faLocationDot} className="w-3" />}
        title={profile?.location_label ?? ''}
        meta={isDefault ? 'A stand-in until you share yours' : 'Saved from your browser'}
      />

      <div className="flex flex-wrap gap-2 pt-1">
        <Action
          ref={useMyLocationRef}
          type="button"
          variant="secondary"
          onClick={saveCurrentLocation}
          disabled={busy}
        >
          <FontAwesomeIcon icon={faLocationCrosshairs} className="w-3" />
          {locating ? 'Locating…' : 'Use my location'}
        </Action>
        {!isDefault && (
          <Action type="button" variant="ghost-danger" onClick={handleClear} disabled={busy}>
            <FontAwesomeIcon icon={faXmark} className="w-3" />
            Clear location
          </Action>
        )}
      </div>
    </Card>
  )
}
