import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { useDoneChips } from '../../hooks/useDoneChips'
import { useToday } from '../../hooks/useToday'
import type { Plant } from '../../types/plant'
import { byLateness, type CareChip, type DoneChip, nextFewDays, type RowKey } from '../../utils/home/nextFewDays'
import { SHOWN_PER_ROOM } from '../../utils/house/rooms'
import { COLLAPSE, DURATION, FADE, INSTANT_EXIT, TRANSITION } from '../../utils/motion'
import { pluralize } from '../../utils/pluralize'
import Action from '../ui/Action'
import AnimatedHeight from '../ui/AnimatedHeight'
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

// On the house, onOpen brings a chip's plant forward; on the Simple view it is
// not given and chips open their pages.
// A row's chips beyond the five arrive one after another, and leave the other
// way round a little quicker, so opening reads as the row filling in.
const CHIP_STAGGER = 0.045
const CHIP_STAGGER_OUT = 0.03

// The link at the end of the row stays one button, so focus stays on it; its
// words leave at once and come back once the last chip has finished arriving
// or leaving, so they never slide across the chips.
function toggleAfterChips(count: number, isOpen: boolean) {
  const wait = (count - 1) * (isOpen ? CHIP_STAGGER : CHIP_STAGGER_OUT) + DURATION.quick
  return {
    initial: { opacity: 0 },
    animate: { opacity: 1, transition: { ...TRANSITION.quick, delay: wait } },
    exit: { opacity: 0, transition: { duration: INSTANT_EXIT } },
  }
}

function staggeredChip(index: number, count: number) {
  return {
    initial: { opacity: 0, scale: 0.85 },
    animate: { opacity: 1, scale: 1, transition: { ...TRANSITION.quick, delay: index * CHIP_STAGGER } },
    exit: {
      opacity: 0,
      scale: 0.85,
      transition: { ...TRANSITION.quickExit, delay: (count - 1 - index) * CHIP_STAGGER_OUT },
    },
  }
}

export type NextFewDaysProps = {
  plants: Plant[]
  onOpen?: (plantId: number) => void
}

// Reads the plants Home already has, so it can't disagree with the tiles and
// has no loading or error state of its own. A row longer than five opens in
// place: its "+n more" shows the rest of its chips, and "Show fewer" folds them.
export default function NextFewDays({ plants, onOpen }: NextFewDaysProps) {
  const today = useToday()
  const [openRows, setOpenRows] = useState<RowKey[]>([])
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
      return { key, label, shown, rest: chips.slice(ROW_CAP) }
    })
    .filter(({ shown }) => shown.length > 0)

  const careDaysMeta = daysWithCare > 0 && <Card.Meta>{`${pluralize(daysWithCare, 'day')} with care`}</Card.Meta>

  return (
    <SectionCard title="Next few days" meta={careDaysMeta} size="sm">
      <div>
        {rows.length === 0 && <p className="text-[13px] italic text-ink-soft">Nothing due this week.</p>}
        <ul className="ml-[5px] border-l-[1.5px] border-paper-edge">
          <AnimatePresence initial={false}>
            {rows.map(({ key, label, shown, rest }) => {
              const look = rowLook(key)
              const isOpen = openRows.includes(key)
              const restId = `next-few-days-rest-${key}`
              const toggle = () =>
                setOpenRows((open) => (open.includes(key) ? open.filter((row) => row !== key) : [...open, key]))
              return (
                <motion.li key={key} {...COLLAPSE}>
                  <div className="relative flex flex-col gap-1 py-1.5 pl-4">
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[5.5px] top-2 w-[9px] h-[9px] rounded-full ring-1 ${look.dot}`}
                    />
                    <span className={`eyebrow-label ${look.label}`}>{label}</span>
                    <AnimatedHeight>
                      <ul id={restId} className="flex flex-wrap gap-x-1.5 gap-y-1">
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
                          {isOpen &&
                            rest.map((chip, index) => (
                              <motion.li
                                key={chip.plant.id}
                                className="min-w-0 max-w-full"
                                {...staggeredChip(index, rest.length)}
                              >
                                <PlantChip chip={chip} onOpen={onOpen} />
                              </motion.li>
                            ))}
                          {rest.length > 0 && (
                            <motion.li key="toggle" className="self-center text-[11px] font-extrabold" {...FADE}>
                              <Action
                                variant="link"
                                aria-expanded={isOpen}
                                aria-controls={restId}
                                aria-label={
                                  isOpen
                                    ? `Show fewer for ${label.toLowerCase()}`
                                    : `Show ${rest.length} more for ${label.toLowerCase()}`
                                }
                                onClick={toggle}
                              >
                                <AnimatePresence initial={false}>
                                  <motion.span
                                    key={isOpen ? 'fewer' : 'more'}
                                    {...toggleAfterChips(rest.length, isOpen)}
                                  >
                                    {isOpen ? 'Show fewer' : `+${rest.length} more`}
                                  </motion.span>
                                </AnimatePresence>
                              </Action>
                            </motion.li>
                          )}
                        </AnimatePresence>
                      </ul>
                    </AnimatedHeight>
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
