import { useEffect, useState } from 'react'
import { currentHour, msUntilMidnight, todayISO } from '../utils/date/input'
import { useAuth } from './useAuth'

type LocalClock = { today: string; hour: number }

function readClock(timeZone: string | null | undefined) {
  return { timeZone, today: todayISO(timeZone), hour: currentHour(timeZone) }
}

// The date and hour in the user's profile timezone, the day the server
// schedules against. Re-checked at that zone's midnight and whenever the tab
// comes back, because timers stall while a laptop sleeps. So the hour is as of
// the last look at the page, which is close enough to greet by.
//
// Both live in state rather than being read from the clock in render: the
// React Compiler caches `todayISO(timeZone)` while the zone is unchanged, so a
// render-time read would stay on yesterday.
export function useLocalClock(): LocalClock {
  const { user } = useAuth()
  const timeZone = user?.timezone
  const [checked, setChecked] = useState(() => readClock(timeZone))

  if (checked.timeZone !== timeZone) setChecked(readClock(timeZone))

  const { today, hour } = checked

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new day re-arms the timer for the next midnight
  useEffect(() => {
    const recheck = () => setChecked(readClock(timeZone))
    const timer = setTimeout(recheck, msUntilMidnight(timeZone) + 1000)
    window.addEventListener('focus', recheck)
    document.addEventListener('visibilitychange', recheck)

    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', recheck)
      document.removeEventListener('visibilitychange', recheck)
    }
  }, [timeZone, today])

  return { today, hour }
}

export function useToday(): string {
  return useLocalClock().today
}
