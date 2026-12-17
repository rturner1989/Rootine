import { useEffect, useState } from 'react'
import { msUntilMidnight, todayISO } from '../utils/dateInput'
import { useAuth } from './useAuth'

// Today's date in the user's profile timezone, the day the server schedules
// against. Re-checked at that zone's midnight and whenever the tab comes
// back, because timers stall while a laptop sleeps.
export function useToday(): string {
  const { user } = useAuth()
  const timeZone = user?.timezone
  const today = todayISO(timeZone)
  const [, setCheckedDay] = useState(today)

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new day re-arms the timer for the next midnight
  useEffect(() => {
    const recheck = () => setCheckedDay(todayISO(timeZone))
    const timer = setTimeout(recheck, msUntilMidnight(timeZone) + 1000)
    window.addEventListener('focus', recheck)
    document.addEventListener('visibilitychange', recheck)

    return () => {
      clearTimeout(timer)
      window.removeEventListener('focus', recheck)
      document.removeEventListener('visibilitychange', recheck)
    }
  }, [timeZone, today])

  return today
}
