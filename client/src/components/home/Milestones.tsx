import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { useAchievements } from '../../hooks/useAchievements'
import { useAuth } from '../../hooks/useAuth'
import { useToday } from '../../hooks/useToday'
import type { Achievement } from '../../types/achievement'
import { daysAgoLabel } from '../../utils/dates'
import { milestoneGlyph } from '../../utils/milestoneGlyphs'
import { CELEBRATE_SPRING, COLLAPSE } from '../../utils/motion'
import Action from '../ui/Action'
import Card from '../ui/Card'
import WidgetError from '../ui/errors/WidgetError'
import Heading from '../ui/Heading'

const SHOWN = 12

function newestId(achievements: Achievement[]): number {
  return Math.max(0, ...achievements.map(({ id }) => id))
}

function ownerOf({ metadata }: Achievement): string {
  return typeof metadata.plant_nickname === 'string' ? metadata.plant_nickname : 'for the whole house'
}

export type MilestonesProps = { hasPlants: boolean }

export default function Milestones({ hasPlants }: MilestonesProps) {
  const { data: achievements, isFetched, refetch } = useAchievements()
  const { user } = useAuth()
  const today = useToday()
  const [pickedId, setPickedId] = useState<number | null>(null)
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
      <Card variant="paper-warm" className="gap-2.5 p-4">
        {renderHeader()}
        <WidgetError label="Couldn't load your milestones just now." onRetry={() => refetch()} />
      </Card>
    )
  }

  function renderHeader(earned?: number) {
    return (
      <Card.Header divider={false} className="flex items-baseline justify-between gap-3">
        <Heading as="h2" variant="panel" className="!text-[18px] text-ink">
          Milestones
        </Heading>
        {earned !== undefined && <Card.Meta>{`${earned} earned`}</Card.Meta>}
      </Card.Header>
    )
  }

  // The medals have a presence of their own: the card's says nothing inside it
  // animates in, which would hold back a new medal too.
  function renderMedals(earned: Achievement[]) {
    const shown = earned.slice(0, SHOWN)
    const picked = shown.find(({ id }) => id === pickedId) ?? shown[0]

    return (
      <Card variant="paper-warm" className="gap-2.5 p-4">
        {renderHeader(earned.length)}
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
                  <Action
                    variant="unstyled"
                    aria-label={achievement.label}
                    aria-pressed={achievement.id === picked.id}
                    onClick={() => setPickedId(achievement.id)}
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
          <span className="block text-xs text-ink-soft">
            {`${daysAgoLabel(picked.earned_at, today, user?.timezone)} · ${ownerOf(picked)}`}
          </span>
        </p>
      </Card>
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
