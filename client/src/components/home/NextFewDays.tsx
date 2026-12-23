import { AnimatePresence, motion } from 'motion/react'
import { useDoneChips } from '../../hooks/useDoneChips'
import { useToday } from '../../hooks/useToday'
import type { Plant } from '../../types/plant'
import { COLLAPSE, TRANSITION } from '../../utils/motion'
import { byLateness, type CareChip, type DoneChip, nextFewDays, type RowKey } from '../../utils/nextFewDays'
import { pluralize } from '../../utils/pluralize'
import Card from '../ui/Card'
import Heading from '../ui/Heading'
import PlantChip, { DonePlantChip } from './PlantChip'

const TODAY_CAP = 6
const ROW_CAP = 4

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

export type NextFewDaysProps = { plants: Plant[] }

// Reads the plants Home already has, so it can't disagree with the tiles and
// has no loading or error state of its own.
export default function NextFewDays({ plants }: NextFewDaysProps) {
  const today = useToday()
  const { doneChips, forget } = useDoneChips(plants)
  const days = nextFewDays(plants, today)
  const daysWithCare = days.filter(({ key }) => key !== 'overdue').length

  const current = CURRENT_ROWS.map((row) => days.find(({ key }) => key === row.key) ?? { ...row, chips: [] })
  const later = days.filter(({ key }) => key !== 'overdue' && key !== 0)
  const rows = [...current, ...later]
    .map(({ key, label, chips }) => {
      const cap = key === 0 ? TODAY_CAP : ROW_CAP
      const live: ShownChip[] = chips.slice(0, cap).map((chip) => ({ chip }))
      const done: ShownChip[] = doneChips
        .filter((held) => held.row === key && !chips.some(({ plant }) => plant.id === held.chip.plant.id))
        .map((held) => ({ chip: held.chip, done: held }))
      const shown = [...live, ...done].sort((first, second) => byLateness(first.chip, second.chip))
      return { key, label, shown, more: chips.length - live.length }
    })
    .filter(({ shown }) => shown.length > 0)

  return (
    <Card variant="paper-warm" className="gap-2.5 p-4">
      <Card.Header divider={false} className="flex items-baseline justify-between gap-3">
        <Heading as="h2" variant="panel" className="!text-[18px] text-ink">
          Next few days
        </Heading>
        {daysWithCare > 0 && <Card.Meta>{`${pluralize(daysWithCare, 'day')} with care`}</Card.Meta>}
      </Card.Header>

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
                          <motion.li
                            key={chip.plant.id}
                            className="min-w-0 max-w-full"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0, transition: TRANSITION.standardExit }}
                            transition={TRANSITION.standard}
                          >
                            {done ? (
                              <DonePlantChip chip={chip} onEnd={() => forget(done)} />
                            ) : (
                              <PlantChip chip={chip} />
                            )}
                          </motion.li>
                        ))}
                      </AnimatePresence>
                      {more > 0 && (
                        <li className="self-center text-[11px] font-extrabold text-ink-soft">{`+${more} more`}</li>
                      )}
                    </ul>
                  </div>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      </div>
    </Card>
  )
}
