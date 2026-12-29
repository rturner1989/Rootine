import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { useAchievements } from '../../hooks/useAchievements'
import { useAuth } from '../../hooks/useAuth'
import { useToday } from '../../hooks/useToday'
import type { Achievement } from '../../types/achievement'
import { daysAgoLabel } from '../../utils/date/format'
import { MILESTONES_SHOWN, milestoneNote, pickedMilestone } from '../../utils/home/milestones'
import { milestoneGlyph } from '../../utils/milestoneGlyphs'
import { CELEBRATE_SPRING, COLLAPSE } from '../../utils/motion'
import Action from '../ui/Action'
import Card from '../ui/Card'
import WidgetError from '../ui/errors/WidgetError'
import SectionCard from '../ui/SectionCard'

function newestId(achievements: Achievement[]): number {
  return Math.max(0, ...achievements.map(({ id }) => id))
}

// Home keeps which medal is picked, so the house can dot that medal's pot.
// drawnPlants (the house only): id to nickname of each plant drawn, so the note
// can point at the gold dot.
export type MilestonesProps = {
  hasPlants: boolean
  pickedId: number | null
  onPick: (achievementId: number) => void
  drawnPlants?: Map<number, string>
}

export default function Milestones({ hasPlants, pickedId, onPick, drawnPlants }: MilestonesProps) {
  const { data: achievements, isFetched, refetch } = useAchievements()
  const { user } = useAuth()
  const today = useToday()
  // The newest one there when the list first arrived. Anything later was
  // earned with Home open, and pops in.
  const [openedWith, setOpenedWith] = useState<number | null>(null)

  if (achievements && openedWith === null) setOpenedWith(newestId(achievements))

  function renderCard() {
    // Data first, so a refresh that fails keeps the medals on screen. Then
    // isFetched, not isError, which goes false while Try again is running and
    // would close the card under the button.
    if (achievements) return achievements.length > 0 && hasPlants ? renderMedals(achievements) : null
    if (!isFetched) return null

    return (
      <SectionCard title="Milestones" size="sm">
        <WidgetError label="Couldn't load your milestones just now." onRetry={() => refetch()} />
      </SectionCard>
    )
  }

  // The medals have a presence of their own: the card's says nothing inside it
  // animates in, which would hold back a new medal too.
  function renderMedals(earned: Achievement[]) {
    const shown = earned.slice(0, MILESTONES_SHOWN)
    const picked = pickedMilestone(earned, pickedId) ?? shown[0]
    const note = milestoneNote(picked, drawnPlants)
    const earnedLabel = daysAgoLabel(picked.earned_at, today, user?.timezone)

    return (
      <SectionCard title="Milestones" meta={<Card.Meta>{`${earned.length} earned`}</Card.Meta>} size="sm">
        <ul className="flex flex-wrap gap-2.5">
          <AnimatePresence>
            {shown.map((achievement) => {
              const isNew = openedWith !== null && achievement.id > openedWith
              return (
                <motion.li
                  key={achievement.id}
                  initial={isNew ? { scale: 0 } : false}
                  animate={{ scale: 1 }}
                  transition={CELEBRATE_SPRING}
                  className={isNew ? 'medal-earned' : undefined}
                >
                  {/* biome-ignore lint/plugin: a medal is a toggle in a set, drawn by the medal utility and named by the line beside it, so it has no tooltip and no ActionIcon look */}
                  <Action
                    variant="unstyled"
                    aria-label={achievement.label}
                    aria-pressed={achievement.id === picked.id}
                    onClick={() => onPick(achievement.id)}
                    className="medal"
                  >
                    <FontAwesomeIcon icon={milestoneGlyph(achievement.kind)} className="w-4 h-4" aria-hidden="true" />
                  </Action>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
        <p aria-live="polite" className="min-h-[34px] text-[13px] leading-[1.35] text-ink [overflow-wrap:anywhere]">
          <strong>{picked.label}</strong>
          <span className="block text-xs text-ink-soft">{note ? `${earnedLabel} · ${note}` : earnedLabel}</span>
        </p>
      </SectionCard>
    )
  }

  const card = renderCard()

  return (
    <AnimatePresence initial={false}>
      {card && (
        <motion.div key="milestones" {...COLLAPSE} className="shrink-0">
          {card}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
