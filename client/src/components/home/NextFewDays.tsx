import { AnimatePresence, motion } from 'motion/react'
import { useDoneChips } from '../../hooks/useDoneChips'
import { useToday } from '../../hooks/useToday'
import type { Plant } from '../../types/plant'
import { byLateness, type CareChip, type DoneChip, nextFewDays, type RowKey } from '../../utils/home/nextFewDays'
import { SHOWN_PER_ROOM } from '../../utils/house/rooms'
import { COLLAPSE, FADE } from '../../utils/motion'
import { pluralize } from '../../utils/pluralize'
import Action from '../ui/Action'
import Card from '../ui/Card'
import SectionCard from '../ui/SectionCard'
import PlantChip, { DonePlantChip } from './PlantChip'

// Each row shows as many plants as a room on the house draws.
const ROW_CAP = SHOWN_PER_ROOM

const ROW_LOOK = {
  overdue: { dot: 'bg-coral ring-coral-edge', label: 'text-coral-deep' },
  today: { dot: 'bg-emerald ring-emerald', label: 'text-emerald' },
  later: { dot: 'bg-paper ring-control-edge', label: 'text-ink-softer' },
}

const CURRENT_ROWS = [
  { key: 'overdue', label: 'Overdue' },
  { key: 0, label: 'Today' },
] as const

type ShownChip = { chip: CareChip; done?: DoneChip }

function rowLook(key: RowKey) {
  if (key === 'overdue') return ROW_LOOK.overdue
  return key === 0 ? ROW_LOOK.today : ROW_LOOK.later
}

// On the house, onOpen brings a chip's plant forward and onMore opens the list
// of a row's plants beyond the five it shows; on the Simple view neither is
// given, chips open their pages and "+n more" is plain text.
export type NextFewDaysProps = {
  plants: Plant[]
  onOpen?: (plantId: number) => void
  onMore?: (row: RowKey) => void
}

// Reads the plants Home already has, so it can't disagree with the tiles and
// has no loading or error state of its own.
export default function NextFewDays({ plants, onOpen, onMore }: NextFewDaysProps) {
  const today = useToday()
  const { doneChips, forget } = useDoneChips(plants)
  const days = nextFewDays(plants, today)
  const daysWithCare = days.filter(({ key }) => key !== 'overdue').length

  const current = CURRENT_ROWS.map((row) => days.find(({ key }) => key === row.key) ?? { ...row, chips: [] })
  const later = days.filter(({ key }) => key !== 'overdue' && key !== 0)
  const rows = [...current, ...later]
    .map(({ key, label, chips }) => {
      const live: ShownChip[] = chips.slice(0, ROW_CAP).map((chip) => ({ chip }))
      const done: ShownChip[] = doneChips
        .filter((held) => held.row === key && !chips.some(({ plant }) => plant.id === held.chip.plant.id))
        .map((held) => ({ chip: held.chip, done: held }))
      const shown = [...live, ...done].sort((first, second) => byLateness(first.chip, second.chip))
      return { key, label, shown, more: chips.length - live.length }
    })
    .filter(({ shown }) => shown.length > 0)

  const careDaysMeta = daysWithCare > 0 && <Card.Meta>{`${pluralize(daysWithCare, 'day')} with care`}</Card.Meta>

  return (
    <SectionCard title="Next few days" meta={careDaysMeta} size="sm">
      <div>
        {rows.length === 0 && <p className="text-[13px] italic text-ink-soft">Nothing due this week.</p>}
        <ul className="ml-[5px] border-l-[1.5px] border-paper-edge">
          <AnimatePresence initial={false}>
            {rows.map(({ key, label, shown, more }) => {
              const look = rowLook(key)
              return (
                <motion.li key={key} {...COLLAPSE}>
                  <div className="relative flex flex-col gap-1 py-1.5 pl-4">
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[5.5px] top-2 w-[9px] h-[9px] rounded-full ring-1 ${look.dot}`}
                    />
                    <span className={`eyebrow-label ${look.label}`}>{label}</span>
                    <ul className="flex flex-wrap gap-x-1.5 gap-y-1">
                      <AnimatePresence initial={false}>
                        {shown.map(({ chip, done }) => (
                          <motion.li key={chip.plant.id} className="min-w-0 max-w-full" {...FADE}>
                            {done ? (
                              <DonePlantChip chip={chip} onEnd={() => forget(done)} />
                            ) : (
                              <PlantChip chip={chip} onOpen={onOpen} />
                            )}
                          </motion.li>
                        ))}
                      </AnimatePresence>
                      {more > 0 && (
                        <li className="self-center text-[11px] font-extrabold text-ink-soft">
                          {onMore ? (
                            <Action
                              variant="link"
                              scheme="inherit"
                              aria-label={`Show the ${more} more for ${label.toLowerCase()}`}
                              onClick={() => onMore(key)}
                            >
                              {`+${more} more`}
                            </Action>
                          ) : (
                            `+${more} more`
                          )}
                        </li>
                      )}
                    </ul>
                  </div>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      </div>
    </SectionCard>
  )
}
