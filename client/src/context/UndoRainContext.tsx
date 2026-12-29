import { createContext, type ReactNode, useState } from 'react'
import UndoRainDayDialog from '../components/journal/UndoRainDayDialog'
import type { RainJournalEntry } from '../types/journal'

export type UndoRain = {
  askToUndoRain: (entry: RainJournalEntry) => void
}

const UndoRainContext = createContext<UndoRain | null>(null)

export default UndoRainContext

export type UndoRainProviderProps = {
  onAsk: () => void
  children: ReactNode
}

// "It didn't rain here" on any rainy day's row below, and the confirm it opens.
// The confirm lives out here because the row may sit in the day popover, which
// onAsk closes first: two modals would fight over Tab.
export function UndoRainProvider({ onAsk, children }: UndoRainProviderProps) {
  const [rainDayId, setRainDayId] = useState<number | null>(null)

  function askToUndoRain(entry: RainJournalEntry) {
    onAsk()
    setRainDayId(entry.rain_day_id)
  }

  function close(closedRainDayId: number | null) {
    setRainDayId((openRainDayId) => (openRainDayId === closedRainDayId ? null : openRainDayId))
  }

  return (
    <UndoRainContext.Provider value={{ askToUndoRain }}>
      {children}
      <UndoRainDayDialog rainDayId={rainDayId} onClose={close} />
    </UndoRainContext.Provider>
  )
}
