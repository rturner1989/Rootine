import { faLocationDot } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useWeatherLocation } from '../../hooks/useWeatherLocation'
import Action from '../ui/Action'

export default function LocationButton() {
  const { saveCurrentLocation, locating, busy } = useWeatherLocation()

  return (
    <Action
      variant="unstyled"
      onClick={saveCurrentLocation}
      disabled={busy}
      className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full text-[11px] font-bold text-emerald hover:bg-mint/60 transition-colors disabled:opacity-60"
    >
      <FontAwesomeIcon icon={faLocationDot} className="w-3 h-3" />
      {locating ? 'Locating…' : 'Use my location'}
    </Action>
  )
}
