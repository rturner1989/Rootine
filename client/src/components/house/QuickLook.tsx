import { faCheck, faDroplet, faSeedling } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'
import { useCare } from '../../hooks/useCare'
import { narratorLine, reactionLine } from '../../personality/narrator'
import type { CareType } from '../../types/careLog'
import type { Plant } from '../../types/plant'
import { stateLine, whereLine } from '../../utils/care/status'
import { HEALTH_LOOK } from '../../utils/plant/health'
import Action from '../ui/Action'
import Heading from '../ui/Heading'

type Tool = {
  careType: CareType
  label: string
  doneLabel: string
  icon: typeof faDroplet
  flag: string | null
}

// Water and Feed always show. One whose care is due takes the brand fill and a
// flag saying how; a watering held for rain reads "Water anyway" and stays
// plain, since nothing asks for it.
function toolsFor(plant: Plant): Tool[] {
  const lateness = (days: number | null) => ((days ?? 0) < 0 ? 'overdue' : 'due today')
  const waterLabel = plant.left_to_rain ? 'Water anyway' : 'Water'
  const waterFlag = plant.care_due.includes('water') ? lateness(plant.days_until_water) : null
  const feedFlag = plant.care_due.includes('feed') ? lateness(plant.days_until_feed) : null
  return [
    { careType: 'watering', label: waterLabel, doneLabel: 'Watered', icon: faDroplet, flag: waterFlag },
    { careType: 'feeding', label: 'Feed', doneLabel: 'Fed', icon: faSeedling, flag: feedFlag },
  ]
}

// The flag is part of the name, since the label replaces what the button shows.
function toolName(tool: Tool, nickname: string, isDone: boolean): string {
  if (isDone) return `${tool.doneLabel} ${nickname}`
  if (tool.flag) return `${tool.label} ${nickname}, ${tool.flag}`

  return `${tool.label} ${nickname}`
}

// A done care keeps its rim; only a button that can still be pressed lifts on hover.
function discLook(isDone: boolean, isHeld: boolean, isDue: boolean): string {
  if (isDone) return 'care-tool-done'

  const lift = isHeld ? '' : 'group-hover:shadow-warm-md'
  return isDue ? `care-tool-due ${lift}` : lift
}

function photoCaption(plant: Plant): string {
  return plant.photo?.source === 'own' ? 'Your photo' : 'Species photo'
}

export type QuickLookProps = { plant: Plant }

// A plant brought forward: its state, name and where it lives, its photo, what
// the narrator says, and Water and Feed, built like care from a tile. A care
// logged here leaves its button done and the narrator's reaction in place until
// the quick look closes (it is remounted for each plant).
export default function QuickLook({ plant }: QuickLookProps) {
  const { logCare, isOff, isLogging } = useCare(plant)
  const [done, setDone] = useState<CareType[]>([])
  const [reaction, setReaction] = useState<string | null>(null)
  const [hasPhotoFailed, setHasPhotoFailed] = useState(false)
  const health = HEALTH_LOOK[plant.health_state]

  function care(careType: CareType) {
    const line = reactionLine(plant, careType)
    logCare(careType, line, () => {
      setDone((previous) => [...previous, careType])
      setReaction(line)
    })
  }

  return (
    <div className="flex w-full flex-col gap-2.5">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <span className={`eyebrow-label ${health.textClass}`}>{stateLine(plant)}</span>
          <Heading as="h2" variant="display-lg" className="text-ink">
            {plant.nickname}
          </Heading>
          <p className="m-0 text-[13px] text-ink-soft [overflow-wrap:anywhere]">{whereLine(plant)}</p>
        </div>
        {plant.photo && !hasPhotoFailed && (
          <figure className="m-0 flex w-[76px] shrink-0 flex-col items-center gap-1">
            <img
              src={plant.photo.url}
              alt=""
              onError={() => setHasPhotoFailed(true)}
              className="h-[76px] w-[76px] rounded-md object-cover"
            />
            <figcaption className="text-center text-[10px] leading-tight text-ink-soft">
              {photoCaption(plant)}
            </figcaption>
          </figure>
        )}
      </div>
      <p aria-live="polite" className="mt-1.5 mb-2 min-h-[60px] font-display text-[21px] italic leading-snug text-ink">
        {reaction ?? narratorLine(plant)}
      </p>
      <div className="flex flex-wrap gap-[18px]">
        {toolsFor(plant).map((tool) => {
          const isDone = done.includes(tool.careType)
          const isBusy = isLogging(tool.careType)
          const isHeld = isBusy || isOff(tool.careType)
          return (
            <Action
              key={tool.careType}
              variant="unstyled"
              aria-disabled={isDone || isHeld || undefined}
              aria-busy={isBusy || undefined}
              aria-label={toolName(tool, plant.nickname, isDone)}
              onClick={() => !isDone && !isHeld && care(tool.careType)}
              className="group flex w-[84px] flex-col items-center gap-2 rounded-md"
            >
              <span className={`care-tool-disc ${discLook(isDone, isHeld, Boolean(tool.flag))}`}>
                <FontAwesomeIcon icon={tool.icon} className="w-5 h-5" aria-hidden="true" />
                {!isDone && tool.flag && <span className="care-flag">{tool.flag}</span>}
              </span>
              <span
                className={`text-center text-xs leading-tight font-extrabold ${isDone ? 'text-ink-soft' : 'text-ink'}`}
              >
                {isDone ? tool.doneLabel : tool.label}
                {isDone && <FontAwesomeIcon icon={faCheck} className="ml-1 w-2.5 h-2.5" aria-hidden="true" />}
              </span>
            </Action>
          )
        })}
      </div>
      <Action
        variant="link"
        to={`/plants/${plant.id}`}
        className="self-start text-[13px] font-extrabold [overflow-wrap:anywhere]"
      >
        Open {plant.nickname}'s page →
      </Action>
    </div>
  )
}
