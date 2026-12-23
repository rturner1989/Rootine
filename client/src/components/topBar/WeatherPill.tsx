import {
  faCloud,
  faCloudBolt,
  faCloudRain,
  faCloudShowersHeavy,
  faCloudSun,
  faLocationDot,
  faSmog,
  faSnowflake,
  faSun,
  type IconDefinition,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { motion } from 'motion/react'
import { useWeather } from '../../hooks/useWeather'
import { TRANSITION } from '../../utils/motion'
import Action from '../ui/Action'

const DISCS = {
  sun: 'bg-[image:var(--gradient-sunshine)] text-sunshine-deep',
  cloud: 'bg-[image:var(--gradient-overcast)] text-ink-soft',
  rain: 'bg-[image:var(--gradient-rain)] text-sky-deep',
}

// Keyed by OpenMeteoClient's icon_name.
const SKIES: Record<string, { icon: IconDefinition; disc: string }> = {
  sun: { icon: faSun, disc: DISCS.sun },
  'cloud-sun': { icon: faCloudSun, disc: DISCS.sun },
  cloud: { icon: faCloud, disc: DISCS.cloud },
  smog: { icon: faSmog, disc: DISCS.cloud },
  'cloud-rain': { icon: faCloudRain, disc: DISCS.rain },
  'cloud-showers-heavy': { icon: faCloudShowersHeavy, disc: DISCS.rain },
  snowflake: { icon: faSnowflake, disc: DISCS.rain },
  'cloud-bolt': { icon: faCloudBolt, disc: DISCS.rain },
}

// Shown only on Home; the top bar decides. Nothing while the weather loads or
// when it has failed: it is a nicety, not something to report on.
export default function WeatherPill() {
  const { today, locationLabel, isDefaultLocation } = useWeather()
  if (!today) return null

  function renderPill(weather: NonNullable<typeof today>) {
    if (isDefaultLocation) {
      return (
        <Action to="/me" variant="flat">
          <FontAwesomeIcon icon={faLocationDot} className="w-3 h-3 text-emerald" aria-hidden="true" />
          Add your location
        </Action>
      )
    }

    const { icon, disc } = SKIES[weather.icon_name] ?? SKIES.cloud
    const temperature = weather.temperature === null ? null : `${Math.round(weather.temperature)}°`
    const words = [weather.label, locationLabel].filter(Boolean)

    return (
      <p className="flex items-center gap-2 h-9 pl-1 pr-3.5 rounded-full bg-paper/80 ring-1 ring-inset ring-paper-edge text-[13px]">
        <span className="sr-only">{`Weather: ${[temperature, ...words].filter(Boolean).join(', ')}`}</span>
        <span
          aria-hidden="true"
          className={`shrink-0 w-7 h-7 rounded-full flex items-center justify-center shadow-warm-sm ${disc}`}
        >
          <FontAwesomeIcon icon={icon} className="w-3 h-3" />
        </span>
        {temperature && (
          <span aria-hidden="true" className="font-extrabold text-ink">
            {temperature}
          </span>
        )}
        <span aria-hidden="true" className="hidden desktop:block max-w-[180px] truncate font-semibold text-ink-soft">
          {words.join(' · ')}
        </span>
      </p>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: TRANSITION.quickExit }}
      transition={TRANSITION.standard}
    >
      {renderPill(today)}
    </motion.div>
  )
}
